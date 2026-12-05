import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';
import { createFreshWelcomeTelegramAccount, welcomeTelegramProofStart } from '../bot/utils/welcomeTelegramProvisioning.js';
import { recordWelcomeTelegramSignup } from '../bot/utils/welcomeTelegramSignup.js';
import { verifiedWelcomeSignupKey } from '../bot/utils/welcomeBonusSettlement.js';

const require = createRequire(new URL('../bot/package.json', import.meta.url));
const now = Date.parse('2026-12-05T08:00:00Z');
const startedISO = '2026-12-01T00:00:00Z';
const startsAt = Date.parse(startedISO);
const botToken = 'synthetic-test-bot-key-not-for-production';
const sign = (telegramId) => {
  const p = new URLSearchParams({ user: JSON.stringify({ id: telegramId }), start_param: 'welcome_fixture-inviter', auth_date: String(now / 1000) });
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  p.set('hash', createHmac('sha256', secret).update([...p].map(([k,v])=>k+'='+v).sort().join('\n')).digest('hex'));
  return p.toString();
};

test('fresh proof capture is disabled by default and scopes to the signed Telegram cohort', () => {
  const input = { fresh: true, telegramId: 17, now };
  const env = { BOT_TOKEN: botToken, WELCOME_TELEGRAM_SIGNUP_PROOF_ENABLED: 'true', WELCOME_BONUS_STARTS_AT: startedISO };
  assert.equal(welcomeTelegramProofStart({ ...input, env: {} }), null);
  assert.equal(welcomeTelegramProofStart({ ...input, env }), startsAt);
  for (const override of [{ fresh: false }, { memory: true }, { googleId: 'google-linked' }, { now: startsAt - 1 }, { now: Date.parse('2026-12-21T23:00:00Z') }]) {
    assert.equal(welcomeTelegramProofStart({ ...input, env, ...override }), null);
  }
});

test('transaction seam commits canonical account + proof, aborts failed proof and dedupes concurrent retries', { skip: !process.env.WELCOME_TEST_MONGOD }, async () => {
  const { MongoMemoryReplSet } = require('mongodb-memory-server');
  const { MongoClient } = createRequire(require.resolve('mongodb-memory-server-core'))('mongodb');
  const repl = await MongoMemoryReplSet.create({
    binary: { systemBinary: process.env.WELCOME_TEST_MONGOD },
    instanceOpts: [{ args: ['--nounixsocket'] }],
    replSet: { count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' }
  });
  const client = new MongoClient(repl.getUri());
  try {
    await client.connect();
    const db = client.db('welcome_atomic_provision_fixture');
    const users = db.collection('users');
    const proofs = db.collection('welcome_bonus_verified_signups');
    await users.createIndex({ telegramId: 1 }, { unique: true });
    await db.createCollection('welcome_bonus_verified_signups');
    await users.insertOne({ _id: 'referrer', telegramId: 40, accountId: 'referrer',
      walletAddress: 'fixture-wallet-referrer', referralCode: 'fixture-inviter',
      balance: 21, createdAt: new Date(startsAt-1) });
    const connection = { async transaction(run) {
      const session = client.startSession();
      try { return await session.withTransaction(() => run(session)); }
      finally { await session.endSession(); }
    }};
    const provision = (id, telegramId, { signedId = telegramId, record } = {}) => createFreshWelcomeTelegramAccount({
      db, connection, initData: sign(signedId), botToken, startsAt, clock: () => now, record,
      makeUser: () => {
        const row = { _id: id, accountId: id, telegramId, walletAddress: 'fixture-wallet-'+id, createdAt: new Date(now), balance: 0 };
        return {
          ...row, isNew: true,
          save: async ({ session }) => users.insertOne(row, { session }),
          $session: (value) => assert.equal(value, null)
        };
      }
    });
    await assert.rejects(provision('mismatched', 50, { signedId: 51 }), /proof_not_recorded/);
    assert.equal(await users.findOne({ _id: 'mismatched' }), null);
    await assert.rejects(provision('later-failure', 52, { record: async input => {
      assert.equal(await recordWelcomeTelegramSignup(input), 'recorded');
      throw new Error('synthetic transaction failure');
    }}), /synthetic transaction failure/);
    assert.equal(await users.findOne({ _id: 'later-failure' }), null);
    assert.equal(await proofs.findOne({ _id: verifiedWelcomeSignupKey('later-failure') }), null);
    const candidates = await Promise.allSettled([provision('race-A', 100), provision('race-B', 100)]);
    assert.equal(candidates.filter(x => x.status === 'fulfilled').length, 1);
    assert.equal(candidates.find(x => x.status === 'rejected').reason.code, 11000);
    const winner = candidates.find(x => x.status === 'fulfilled').value;
    assert.equal(await users.countDocuments(), 2);
    assert.equal(await proofs.countDocuments(), 1);
    assert.deepEqual(await proofs.findOne({ _id: verifiedWelcomeSignupKey(winner._id) }),
      { _id: verifiedWelcomeSignupKey(winner._id), inviterId: 'referrer', provider: 'telegram', completedAt: new Date(now) });
    assert.equal((await users.findOne({ _id: 'referrer' })).balance, 21);
    assert.equal((await users.findOne({ _id: winner._id })).balance, 0);
  } finally {
    await client.close();
    await repl.stop();
  }
});
