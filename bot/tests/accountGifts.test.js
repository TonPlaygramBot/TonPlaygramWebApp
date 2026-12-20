import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test, { mock } from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryReplSet, MongoMemoryServer } from 'mongodb-memory-server';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User.js';
import { giftConversionQuote } from '../../shared/giftConversion.js';
import { calculateBalance } from '../utils/userUtils.js';

// node --experimental-test-module-mocks --test bot/tests/accountGifts.test.js
// All accounts live in an ephemeral replica set. Never send or mint anything.
process.env.BOT_TOKEN = 'fixture-only';
process.env.GOOGLE_CLIENT_ID = 'fixture.apps.googleusercontent.com';
delete process.env.NFT_API_BASE_URL;
const notices = [];
const localDb = { launchTimeout: 90000 };
mock.module('../bot.js', { defaultExport: {} });
mock.module('../utils/notifications.js', { namedExports: {
  sendTransferNotification: async () => {}, sendDepositNotification: async () => {},
  sendStorePurchaseNotification: async () => {},
  sendGiftNotification: async (_, telegramId) => { notices.push(telegramId); }
} });
const { default: accounts } = await import('../routes/account.js');
const { purchaseGift, convertOwnedGifts } = await import('../utils/accountGifts.js');

function signed(id) {
  const params = new URLSearchParams({
    user: JSON.stringify({ id }), auth_date: String(Math.floor(Date.now() / 1000))
  });
  const secret = createHmac('sha256', 'WebAppData').update(process.env.BOT_TOKEN).digest();
  const check = [...params].map(([key, value]) => key + '=' + value).sort().join('\n');
  params.set('hash', createHmac('sha256', secret).update(check).digest('hex'));
  return { 'x-telegram-init-data': params.toString() };
}

test('gift quotes use recorded prices and round per gift, excluding device souvenirs and duplicate IDs', () => {
  const historic = { _id: 'A', gift: 'retired', price: 115 };
  assert.deepEqual(giftConversionQuote([historic, { ...historic, _id: 'B' }]), {
    gross: 230, fee: 24, net: 206, count: 2
  });
  for (const rows of [[], [historic, historic], [{ ...historic, deviceOnly: true }], [null],
    [{ ...historic, _id: '' }], [{ ...historic, price: 0 }], [{ ...historic, price: 1.4 }],
    [{ ...historic, price: Number.MAX_SAFE_INTEGER }, { ...historic, _id: 'B' }]]) {
    assert.equal(giftConversionQuote(rows), null);
  }
});

test('gift endpoints enforce ownership and one atomic delivery or redemption', async t => {
  const db = await MongoMemoryReplSet.create({ instanceOpts: [localDb], replSet: { count: 1 } });
  t.after(async () => { await mongoose.disconnect(); await db.stop(); });
  await mongoose.connect(db.getUri());
  await User.init();
  const server = express().use(express.json()).use(accounts).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const post = async (path, body, headers = signed(101)) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
    });
    assert.match(response.headers.get('cache-control'), /no-store/);
    return { status: response.status, ...await response.json() };
  };
  const read = accountId => User.findOne({ accountId }).lean();
  await User.create([
    { accountId: 'A', telegramId: 101, balance: 1000, nickname: '$A' },
    { accountId: 'B', telegramId: 102, balance: 0 },
    { accountId: 'C', googleId: 'google-owner', balance: 500 },
    { accountId: 'blocked', telegramId: 103, isBanned: true },
    { accountId: 'placeholder' }
  ]);
  const order = { fromAccount: 'A', toAccount: 'A', gift: 'fireworks', price: 1, requestId: randomUUID() };
  await t.test('identity hints, another signed account and nonexistent or unclaimed seats never authorize a debit', async () => {
    assert.equal((await post('/gift', order, { 'x-tpc-account-id': 'A' })).status, 401);
    assert.equal((await post('/gift', order, { ...signed(102), 'x-tpc-account-id': 'A' })).status, 403);
    for (const toAccount of ['bot-seat-4', 'blocked', 'placeholder']) {
      assert.equal((await post('/gift', { ...order, toAccount })).status, 404);
    }
    assert.equal((await post('/gift', { ...order, toAccount: { $ne: null } })).status, 400);
    assert.equal(await read('bot-seat-4'), null);
    assert.equal((await read('A')).balance, 1000);
    assert.deepEqual(notices, []);
  });

  await t.test('duplicate self-checkout keeps the debit and a single pending gift on the same account', async () => {
    const pair = await Promise.all([post('/gift', order), post('/gift', order)]);
    assert.ok(pair.every(r => r.success && r.balance === 800 && r.giftId === pair[0].giftId));
    assert.equal(pair.filter(r => r.replayed).length, 1);
    assert.equal((await post('/gift', { ...order, gift: 'coffee_boost' })).status, 409);
    const user = await read('A');
    assert.equal(user.gifts.length, 1);
    assert.equal(user.gifts[0]._id, pair[0].giftId);
    assert.equal(user.gifts[0].price, 200);
    assert.deepEqual(user.transactions.map(tx => [tx.type, tx.amount]), [['gift', -200], ['gift-receive', 0]]);
    assert.deepEqual(notices, [101]);
  });

  const [self] = (await read('A')).gifts;
  const conversion = { accountId: 'A', giftIds: [self._id], action: 'burn', price: 999999 };
  await t.test('quote is read-only and invalid actions, foreign IDs or mixed batches never burn', async () => {
    const before = await read('A');
    const quote = await post('/convert-gifts', { ...conversion, action: 'quote' });
    assert.deepEqual(quote.conversion, { gross: 200, fee: 20, net: 180, count: 1 });
    assert.equal((await post('/convert-gifts', conversion, signed(102))).status, 403);
    for (const body of [{ action: 'bad' }, { giftIds: [] }, { giftIds: [self._id, self._id] },
      { giftIds: [self._id, 'unknown'] }, { action: 'transfer', toAccount: 'A' }]) {
      assert.ok((await post('/convert-gifts', { ...conversion, ...body })).status >= 400);
    }
    assert.deepEqual(await read('A'), before);
  });

  await t.test('concurrent burns credit 90% exactly once and preserve the incomplete historical ledger', async () => {
    const pair = await Promise.all([post('/convert-gifts', conversion), post('/convert-gifts', conversion)]);
    assert.deepEqual(pair.map(r => r.status).sort(), [200, 409]);
    const user = await read('A');
    assert.equal(user.balance, 980);
    assert.equal(user.gifts.length, 0);
    assert.deepEqual(user.transactions.map(tx => [tx.type, tx.amount]), [
      ['gift', -200], ['gift-receive', 200], ['gift-fee', -20]
    ]);
    assert.equal(calculateBalance(user), -20);
    assert.equal((await post('/gift', order)).replayed, true);
    assert.equal((await read('A')).gifts.length, 0);
  });

  await t.test('peer delivery and transfer preserve one inventory ID, token reference and original purchase price', async () => {
    const peer = { ...order, toAccount: 'B', requestId: randomUUID() };
    const result = await Promise.all([post('/gift', peer), post('/gift', peer)]);
    assert.ok(result.every(r => r.success && r.balance === 780));
    assert.equal(result.filter(r => r.replayed).length, 1);
    const { gifts } = await read('B');
    assert.equal(gifts.length, 1);
    assert.deepEqual(notices, [101, 102]);
    const transfer = { accountId: 'B', action: 'transfer', toAccount: 'C', giftIds: [gifts[0]._id] };
    assert.equal((await post('/convert-gifts', transfer, signed(102))).balance, 0);
    assert.equal((await post('/convert-gifts', transfer, signed(102))).status, 409);
    assert.equal((await read('B')).gifts.length, 0);
    const [moved] = (await read('C')).gifts;
    assert.equal(moved._id, gifts[0]._id);
    assert.equal(moved.nftTokenId, gifts[0].nftTokenId);
    assert.equal(moved.price, 200);
    assert.equal(moved.fromAccount, 'B');
  });

  await t.test('Google owner can redeem a batch, preserving old fees, unrelated pending receipts and names literally', async () => {
    t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({ getPayload: () => ({
      aud: process.env.GOOGLE_CLIENT_ID, sub: 'google-owner', iss: 'https://accounts.google.com',
      iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60
    }) }));
    await User.updateOne({ accountId: 'C' }, { $push: {
      gifts: { _id: 'legacy', gift: 'fireworks', price: 115, fromName: '$literal' },
      transactions: { $each: [
        { amount: -37, type: 'gift-fee', giftId: 'historic' },
        { amount: 0, type: 'gift-receive', status: 'pending', giftId: 'unrelated' }
      ] }
    } });
    const before = await read('C');
    const result = await post('/convert-gifts', {
      accountId: 'C', action: 'burn', giftIds: before.gifts.map(g => g._id)
    }, { 'x-google-id-token': 'signed' });
    assert.equal(result.balance, 783);
    assert.deepEqual(result.conversion, { gross: 315, fee: 32, net: 283, count: 2 });
    const { transactions } = await read('C');
    assert.deepEqual(transactions.map(tx => tx.amount), [-37, 0, 200, -20, 115, -12]);
    assert.equal(transactions[4].fromName, '$literal');
    assert.equal(transactions[1].giftId, 'unrelated');
  });

  await t.test('two distinct purchases competing for the last balance cannot overspend', async () => {
    await User.create({ accountId: 'D', telegramId: 104, balance: 200 });
    const buy = () => post('/gift', {
      ...order, fromAccount: 'D', toAccount: 'D', requestId: randomUUID()
    }, signed(104));
    const replies = await Promise.all([buy(), buy()]);
    assert.equal(replies.filter(r => r.success).length, 1);
    assert.ok(replies.some(r => [400, 409].includes(r.status)));
    const user = await read('D');
    assert.equal(user.gifts.length, 1);
    assert.equal(user.balance, 0);
    assert.equal(user.transactions.length, 2);
  });

  await t.test('a transfer and a redemption of the same gift cannot both win', async () => {
    const [gift] = (await read('D')).gifts;
    const selection = { accountId: 'D', giftIds: [gift._id] };
    const [transfer, burn] = await Promise.all([
      post('/convert-gifts', { ...selection, action: 'transfer', toAccount: 'B' }, signed(104)),
      post('/convert-gifts', { ...selection, action: 'burn' }, signed(104))
    ]);
    assert.deepEqual([transfer.status, burn.status].sort(), [200, 409]);
    const user = await read('D');
    assert.equal(user.gifts.length, 0);
    assert.equal(user.balance, transfer.success ? 0 : 180);
    assert.equal((await read('B')).gifts.length, transfer.success ? 1 : 0);
  });

  await t.test('old settled credits and fees can never be redeemed again', async () => {
    await User.create({
      accountId: 'E', telegramId: 105, balance: 160,
      gifts: [{ _id: 'old', gift: 'fireworks', price: 200 }],
      transactions: [
        { type: 'gift-receive', status: 'delivered', amount: 180, giftId: 'old' },
        { type: 'gift-fee', amount: -20 }
      ]
    });
    const before = await read('E');
    for (const action of ['quote', 'burn', 'transfer']) {
      const result = await post('/convert-gifts', {
        accountId: 'E', giftIds: ['old'], action, toAccount: 'B'
      }, signed(105));
      assert.equal(result.status, 409);
    }
    assert.deepEqual(await read('E'), before);
  });

  await t.test('failed destination insert retains every original transfer receipt', async () => {
    const gift = { _id: 'collision', gift: 'laugh_bomb', price: 300 };
    await User.updateOne({ accountId: 'A' }, { $push: { gifts: gift } });
    await User.updateOne({ accountId: 'B' }, { $push: { gifts: gift } });
    const before = await read('A');
    assert.equal((await post('/convert-gifts', {
      accountId: 'A', giftIds: [gift._id], action: 'transfer', toAccount: 'B'
    })).status, 409);
    assert.deepEqual(await read('A'), before);
  });

  await t.test('external mint errors roll back the debit and a retry carries the same provider key', async t => {
    const requests = [];
    const fetchLocal = globalThis.fetch;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      if (url.startsWith('http://127.0.0.1:')) return fetchLocal(url, options);
      assert.equal(url, 'https://mock-mint.invalid/mint');
      requests.push(options);
      if (requests.length === 1) return new Response('Simulated failure', { status: 503 });
      return Response.json({ tokenId: 'synthetic-token' });
    });
    process.env.NFT_API_BASE_URL = 'https://mock-mint.invalid';
    t.after(() => { delete process.env.NFT_API_BASE_URL; });
    await User.create({ accountId: 'F', telegramId: 106, walletAddress: 'fixture-wallet', balance: 200 });
    const body = { ...order, fromAccount: 'F', toAccount: 'F', requestId: randomUUID() };
    const old = await read('F');
    const count = notices.length;
    assert.equal((await post('/gift', body, signed(106))).status, 503);
    assert.deepEqual(await read('F'), old);
    assert.equal(notices.length, count);
    const retry = await post('/gift', body, signed(106));
    assert.equal(retry.balance, 0);
    assert.equal((await post('/gift', body, signed(106))).replayed, true);
    assert.equal(notices.length, count + 1);
    assert.equal(requests.length, 2);
    for (const request of requests) {
      assert.equal(request.headers['Idempotency-Key'], retry.transaction.transactionId);
      assert.deepEqual(JSON.parse(request.body), { giftId: 'fireworks', toAccount: 'fixture-wallet' });
    }
    assert.equal((await read('F')).gifts[0].nftTokenId, 'synthetic-token');
  });
});

test('standalone Mongo accepts single-account operations and never half-applies peer delivery', async t => {
  const db = await MongoMemoryServer.create({ instance: localDb });
  t.after(async () => { await mongoose.disconnect(); await db.stop(); });
  await mongoose.connect(db.getUri());
  await User.create([
    { accountId: 'A', telegramId: 201, balance: 500 },
    { accountId: 'B', telegramId: 202, balance: 0 }
  ]);
  const claims = { telegramId: 201 };
  const order = { fromAccount: 'A', toAccount: 'A', gift: 'fireworks' };
  const result = await purchaseGift(order, claims);
  assert.equal(result.balance, 300);
  const burned = await convertOwnedGifts({ accountId: 'A', giftIds: [result.giftId], action: 'burn' }, claims);
  assert.equal(burned.balance, 480);
  await assert.rejects(purchaseGift({ ...order, toAccount: 'B' }, claims), { code: 20 });
  assert.equal((await User.findOne({ accountId: 'A' })).balance, 480);
  assert.equal((await User.findOne({ accountId: 'B' })).gifts.length, 0);
});
