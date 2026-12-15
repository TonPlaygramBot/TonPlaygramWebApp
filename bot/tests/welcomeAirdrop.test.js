import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import User from '../models/User.js';
import registerStart from '../commands/start.js';
import { welcomeAirdrop } from '../routes/welcomeAirdrop.js';
import { welcomeWindow } from '../utils/welcomeAirdrop.js';

const config = {
  TPG_WELCOME_AIRDROP_ENABLED: 'true',
  TPG_WELCOME_AIRDROP_START_AT: '2030-02-01T00:00:00Z',
  TPG_WELCOME_AIRDROP_END_AT: '2030-03-01T00:00:00.000Z'
};

test('welcome campaign needs explicit approval and ordered UTC bounds', () => {
  const when = (time, overrides = {}) => welcomeWindow(new Date(time), { ...config, ...overrides }).status;
  assert.equal(welcomeWindow(new Date(), {}).status, 'closed');
  assert.equal(when('2030-02-03', { TPG_WELCOME_AIRDROP_ENABLED: 'false' }), 'closed');
  for (const start of ['', '2030-02-01', '2030-02-29T00:00:00Z', '2030-03-01T00:00:00Z']) {
    assert.equal(when('2030-02-03', { TPG_WELCOME_AIRDROP_START_AT: start }), 'closed');
  }
  assert.equal(when('2030-01-31'), 'scheduled');
  assert.equal(when('2030-02-01'), 'open');
  assert.equal(when('2030-03-01'), 'ended');
});

function signedTelegram(telegramId) {
  const params = new URLSearchParams({
    user: JSON.stringify({ id: telegramId }), auth_date: String(Math.floor(Date.now() / 1000))
  });
  const secret = createHmac('sha256', 'WebAppData').update(process.env.BOT_TOKEN).digest();
  const check = [...params].map(([k, v]) => k + '=' + v).sort().join('\n');
  params.set('hash', createHmac('sha256', secret).update(check).digest('hex'));
  return params.toString();
}

test('welcome API and referral paths use the same account and one durable credit per reward', async (t) => {
  const start = new Date(Date.now() - 60_000);
  Object.assign(process.env, {
    BOT_TOKEN: 'offline-test-token',
    TPG_WELCOME_AIRDROP_ENABLED: 'false',
    TPG_WELCOME_AIRDROP_START_AT: start.toISOString(),
    TPG_WELCOME_AIRDROP_END_AT: new Date(Date.now() + 3600_000).toISOString()
  });
  const { default: bot } = await import('../bot.js');
  const notifications = t.mock.method(bot.telegram, 'sendMessage', async () => {});
  const { default: welcome } = await import('../routes/airdrop.js');
  const { default: referrals } = await import('../routes/referral.js');
  const db = await MongoMemoryServer.create();
  t.after(async () => {
    await mongoose.disconnect();
    await db.stop();
  });
  await mongoose.connect(db.getUri());
  await User.init();
  const server = express()
    .use(express.json())
    .use('/api/airdrop', welcome)
    .use('/unavailable', welcomeAirdrop({ users: { db: { readyState: 0 } } }))
    .use('/google-fixture', welcomeAirdrop({
      verify: (req) => req.get('x-google-id-token') === 'verified-test-id' ? { googleId: 'private-sample' } : null
    }))
    .use('/api/referral', referrals)
    .listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');

  const url = '/api/airdrop/welcome';
  async function call(user, path = url, body, proof = user && signedTelegram(user.telegramId)) {
    const headers = { 'Content-Type': 'application/json' };
    if (proof) headers[user.googleId ? 'x-google-id-token' : 'x-telegram-init-data'] = proof;
    if (user) headers['x-tpc-account-id'] = user.accountId;
    const r = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method: body ? 'POST' : 'GET', body: JSON.stringify(body), headers
    });
    if (path.startsWith(url)) assert.match(r.headers.get('cache-control'), /no-store/);
    return { http: r.status, ...(await r.json()) };
  }
  const claim = (who, reward = 'signup', extra) =>
    call(who, url + '/claim', { accountId: who.accountId, reward, ...extra });
  const invite = (who, code, proof) =>
    call(who, '/api/referral/claim', { telegramId: who.telegramId, code }, proof);
  const owner = await User.create({
    telegramId: 1001, createdAt: start, balance: 200, transactions: [{ amount: 15, transactionId: 'older' }]
  });
  const friend = await User.create({ telegramId: 1002 });
  const read = (who) => User.findById(who._id).lean();

  await t.test('anonymous terms are public, signups before opening and banned accounts are ineligible', async () => {
    assert.equal((await call()).status, 'closed');
    assert.equal((await claim(owner)).error, 'campaign_closed');
    process.env.TPG_WELCOME_AIRDROP_ENABLED = 'true';
    const anon = await call();
    assert.equal(anon.status, 'open');
    assert.equal(anon.accountId, null);
    assert.equal(anon.referralCode, null);
    assert.equal(anon.signup, 'locked');
    assert.equal(anon.signupTPG, 5000);
    const old = await User.create({ telegramId: 1003, createdAt: new Date(start.getTime() - 1) });
    assert.equal((await call(old)).signup, 'ineligible');
    assert.equal((await invite(old, owner.referralCode)).error, 'not_eligible');
    assert.equal((await claim(old)).error, 'not_eligible');
    const banned = await User.create({ telegramId: 1004, isBanned: true });
    assert.equal((await claim(banned)).http, 403);
    const prior = await User.create({
      telegramId: 1005, referredBy: '1001',
      transactions: [{ transactionId: 'paid-earlier', amount: 5000, type: 'referral' }]
    });
    assert.equal((await claim(prior)).error, 'not_eligible');
    assert.equal((await call(owner)).signup, 'ready');
    assert.equal((await call(owner)).referralCode, null);
    assert.equal((await read(owner)).balance, 200);
  });

  await t.test('a selected ID, legacy headers, wrong owner, forged amount or signed stranger cannot claim', async () => {
    const body = { accountId: owner.accountId, reward: 'signup' };
    assert.equal((await call(owner, url + '/claim', body, '')).http, 401);
    assert.equal((await call(owner, url, undefined, 'invalid')).http, 401);
    assert.equal((await call(owner, url, undefined, signedTelegram(friend.telegramId))).error, 'account_mismatch');
    assert.equal((await call(owner, url, undefined, signedTelegram(9999))).http, 404);
    assert.equal((await claim(owner, 'signup', { accountId: friend.accountId })).error, 'account_mismatch');
    assert.equal((await claim(owner, 'signup', { amount: 1000000 })).http, 400);
    assert.equal((await claim(owner, '__proto__')).http, 400);
    assert.equal((await claim(owner, 'referral')).error, 'not_eligible');
    assert.equal((await read(owner)).balance, 200);
  });

  await t.test('a database outage or invalid operator dates cannot open a payment path', async () => {
    const body = { accountId: owner.accountId, reward: 'signup' };
    assert.equal((await call(owner, '/unavailable/claim', body)).http, 503);
    const end = process.env.TPG_WELCOME_AIRDROP_END_AT;
    try {
      process.env.TPG_WELCOME_AIRDROP_END_AT = 'invalid';
      assert.equal((await call()).status, 'closed');
      assert.equal((await claim(owner)).error, 'campaign_closed');
      assert.equal((await invite(friend, owner.referralCode)).http, 503);
      assert.equal((await read(friend)).balance, 0);
    } finally {
      process.env.TPG_WELCOME_AIRDROP_END_AT = end;
    }
  });

  await t.test('signup survives retries and concurrency without changing old money', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => claim(owner)));
    assert.equal(results.filter((r) => r.alreadyClaimed === false).length, 1);
    assert.ok(results.every((r) => r.http === 200 && r.balanceTPG === 5200 && r.signup === 'claimed'));
    assert.equal((await read(owner)).transactions.length, 2);
    assert.match(results[0].referralCode, /^w_[A-Za-z0-9_-]{24}$/);
    assert.equal(new Set(results.map((r) => r.referralCode)).size, 1);
    assert.equal((await claim(owner)).alreadyClaimed, true);
    assert.equal((await call(owner)).referral, 'locked');
  });

  await t.test('a signed invite cannot auto-pay or unlock a reward until the friend claims', async () => {
    const code = (await call(owner)).referralCode;
    assert.equal((await invite(friend, code, '')).http, 401);
    assert.equal((await invite(friend, code, signedTelegram(owner.telegramId))).http, 403);
    assert.equal((await invite(friend, friend.referralCode)).message, 'cannot claim own code');
    assert.equal((await invite(friend, code)).message, 'invite recorded');
    assert.equal((await invite(friend, code)).message, 'already claimed');
    assert.equal((await read(owner)).bonusMiningRate, 0.1);
    assert.equal((await read(friend)).balance, 0);
    assert.equal((await claim(owner, 'referral')).error, 'not_eligible');
    assert.equal((await claim(friend)).balanceTPG, 5000);
    assert.equal((await call(owner)).referral, 'ready');
    await User.updateOne({ _id: friend._id }, { $set: { isBanned: true } });
    assert.equal((await claim(owner, 'referral')).error, 'not_eligible');
    await User.updateOne({ _id: friend._id }, { $set: { isBanned: false } });
    const replies = await Promise.all([claim(owner, 'referral'), claim(owner, 'referral')]);
    assert.deepEqual(replies.map((r) => r.alreadyClaimed).sort(), [false, true]);
    const updated = await read(owner);
    assert.equal(updated.balance, 10200);
    assert.equal(updated.transactions.length, 3);
    assert.equal((await call(owner)).referralCode, null);
    assert.equal(notifications.mock.callCount(), 0);
  });

  await t.test('Telegram start registers a qualifying friend once without crediting either wallet', async () => {
    let handler;
    registerStart({ start: (cb) => { handler = cb; } });
    const ctx = { from: { id: 1200 }, startPayload: (await call(friend)).referralCode, reply() {} };
    await handler(ctx);
    await handler(ctx);
    const newUser = await User.findOne({ telegramId: ctx.from.id });
    assert.equal(newUser.balance, 0);
    assert.equal((await read(friend)).bonusMiningRate, 0.1);
    assert.equal((await claim(newUser)).balanceTPG, 5000);
    assert.equal((await call(friend)).referral, 'ready');
    assert.equal((await read(friend)).balance, 5000);
  });

  await t.test('a verified Google inviter can use a private campaign code without sharing their subject', async () => {
    const google = await User.create({ googleId: 'private-sample' });
    const post = await call(google, '/google-fixture/claim',
      { accountId: google.accountId, reward: 'signup' }, 'verified-test-id');
    assert.equal(post.http, 200);
    assert.match(post.referralCode, /^w_[A-Za-z0-9_-]{24}$/);
    assert.ok(!JSON.stringify(post).includes(google.googleId));
    const guest = await User.create({ telegramId: 1210 });
    assert.equal((await invite(guest, post.referralCode)).message, 'invite recorded');
    await claim(guest);
    const current = await call(google, '/google-fixture', undefined, 'verified-test-id');
    assert.equal(current.referralCode, post.referralCode);
    assert.equal(current.referral, 'ready');
  });

  await t.test('durable receipts prevent replay after ledger cleanup, closure and legacy fallback', async () => {
    await User.updateOne({ _id: owner._id }, { $set: { transactions: [] } });
    assert.equal((await claim(owner)).alreadyClaimed, true);
    process.env.TPG_WELCOME_AIRDROP_END_AT = new Date(Date.now() - 1).toISOString();
    assert.equal((await call()).status, 'ended');
    assert.equal((await call(friend)).referralCode, null);
    assert.equal((await claim(friend, 'referral')).error, 'campaign_closed');
    assert.equal((await claim(owner, 'referral')).alreadyClaimed, true);
    process.env.TPG_WELCOME_AIRDROP_ENABLED = 'false';
    assert.equal((await invite(owner, friend.referralCode)).error, 'not_eligible');
    assert.equal((await read(owner)).balance, 10200);
  });

  await t.test('the existing referral scheme outside the campaign still pays once', async () => {
    const inviter = await User.create({ telegramId: 1301 });
    const joining = await User.create({ telegramId: 1302 });
    assert.equal((await invite(joining, inviter.referralCode, '')).http, 401);
    const requests = await Promise.all([invite(joining, inviter.referralCode), invite(joining, inviter.referralCode)]);
    assert.equal(requests.filter((r) => r.message === 'claimed').length, 1);
    for (const account of [inviter, joining]) {
      assert.equal((await read(account)).balance, 5000);
      assert.equal((await read(account)).transactions.length, 1);
    }
    assert.equal(notifications.mock.callCount(), 2);
  });
});
