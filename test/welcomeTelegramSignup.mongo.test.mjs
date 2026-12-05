import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';
import { recordWelcomeTelegramSignup } from '../bot/utils/welcomeTelegramSignup.js';
import { verifiedWelcomeSignupKey } from '../bot/utils/welcomeBonusSettlement.js';

const require = createRequire(new URL('../bot/package.json', import.meta.url));
const now = Date.parse('2026-12-05T08:00:00Z');
const startsAt = now - 86400000;
const botToken = 'local-mongo-fixture-not-a-bot-token';
function sign(telegramId, start = 'welcome_referrer') {
  const p = new URLSearchParams({user: JSON.stringify({id: telegramId}), start_param: start, auth_date: String(now / 1000)});
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  p.set('hash', createHmac('sha256', secret).update([...p].map(([k,v])=>k+'='+v).sort().join('\n')).digest('hex'));
  return p.toString();
}

test('Telegram receipt and first provisioning commit together on isolated Mongo', {skip: !process.env.WELCOME_TEST_MONGOD}, async () => {
  const {MongoMemoryReplSet} = require('mongodb-memory-server');
  const {MongoClient} = createRequire(require.resolve('mongodb-memory-server-core'))('mongodb');
  // Construct the fixture URI locally. The test must never accept an external DB URI.
  const repl = await MongoMemoryReplSet.create({
    binary: {systemBinary: process.env.WELCOME_TEST_MONGOD},
    instanceOpts: [{args:['--nounixsocket']}],
    replSet: {count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}
  });
  const client = new MongoClient(repl.getUri());
  try {
    await client.connect();
    const db = client.db('welcome_telegram_fixture');
    const users = db.collection('users'), proofs = db.collection('welcome_bonus_verified_signups');
    await users.createIndex({telegramId:1},{unique:true});
    await db.createCollection('welcome_bonus_verified_signups');
    const inviter = {_id:'inviter',accountId:'inviter',telegramId:12,referralCode:'referrer',
      walletAddress:'fixture-inviter',createdAt:new Date(startsAt-1),balance:21};
    await users.insertOne(inviter);
    const provision = async (id, telegramId, {failAfterReceipt=false, start, signedId=telegramId} = {}) => {
      const session = client.startSession();
      try {
        return await session.withTransaction(async () => {
          const existing = await users.findOne({telegramId},{session});
          if (existing) return 'existing_account';
          const row = {_id:id,accountId:id,telegramId,walletAddress:'fixture-'+id,createdAt:new Date(now),balance:37};
          await users.insertOne(row,{session});
          const result = await recordWelcomeTelegramSignup({
            db,session,account:row,initData:sign(signedId,start),botToken,startsAt,now
          });
          if (result !== 'recorded') throw new Error('fixture signup proof rejected');
          if (failAfterReceipt) throw new Error('fixture failure after proof');
          return result;
        });
      } finally {
        await session.endSession();
      }
    };

    await assert.rejects(provision('broken', 22,{failAfterReceipt:true}),/fixture failure/);
    assert.equal(await users.findOne({_id:'broken'}),null);
    assert.equal(await proofs.findOne({_id:verifiedWelcomeSignupKey('broken')}),null);
    await assert.rejects(provision('mismatch',23,{signedId:24}),/signup proof rejected/);
    assert.equal(await users.findOne({_id:'mismatch'}),null);
    assert.equal(await proofs.findOne({_id:verifiedWelcomeSignupKey('mismatch')}),null);

    assert.equal(await provision('good',22),'recorded');
    assert.equal(await provision('second-account',22,{start:'legacy_override'}),'existing_account');
    assert.equal(await users.countDocuments(),2);
    assert.equal(await proofs.countDocuments(),1);
    assert.deepEqual(await proofs.findOne({_id:verifiedWelcomeSignupKey('good')}),{
      _id:verifiedWelcomeSignupKey('good'),completedAt:new Date(now),inviterId:'inviter',provider:'telegram'
    });
    assert.equal((await users.findOne({_id:'good'})).balance,37);
    assert.equal((await users.findOne({_id:'inviter'})).balance,21);
    assert.deepEqual((await db.listCollections({}, {nameOnly:true}).toArray()).map(c=>c.name).sort(),
      ['users','welcome_bonus_verified_signups']);
  } finally {
    await client.close();
    await repl.stop();
  }
});
