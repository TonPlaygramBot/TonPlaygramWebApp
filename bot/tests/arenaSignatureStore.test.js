import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHmac, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import express from 'express';
import User from '../models/User.js';
import { approvedArenaSignatureOffers } from '../routes/arenaSignatureStore.js';
import store from '../routes/store.js';
import {
  ARENA_SIGNATURE_DEFAULT_ID as midnight,
  ARENA_SIGNATURE_SKUS
} from '../../webapp/src/config/arenaSignatureCommerce.js';

const paid = ARENA_SIGNATURE_SKUS.filter(item => item.id !== midnight);
const exact = Object.fromEntries(paid.map(({id}) => [id, 175]));
const serialize = JSON.stringify(exact);
const [a, b] = paid.map(item => item.id);
const testToken = 'non-network-fixture-arena-signature';

test('catalog requires complete positive integer prices, flag and wallet cutover', () => {
  assert.equal(new Set(ARENA_SIGNATURE_SKUS.map(item => item.id)).size, 10);
  assert.deepEqual(approvedArenaSignatureOffers('true', serialize), []);
  assert.deepEqual(approvedArenaSignatureOffers('false', serialize, 'verified'), []);
  assert.deepEqual(approvedArenaSignatureOffers('true', '{"unknown":175}', 'verified'), []);
  assert.deepEqual(approvedArenaSignatureOffers('true', JSON.stringify({ ...exact, [a]: '175' }), 'verified'), []);
  assert.deepEqual(approvedArenaSignatureOffers('true', JSON.stringify({ ...exact, [a]: 0 }), 'verified'), []);
  const offers = approvedArenaSignatureOffers('true', serialize, 'verified');
  assert.equal(offers.length, 10);
  assert.equal(offers.find(item => item.id === midnight)?.priceTPG, 0);
  assert.equal(offers.find(item => item.id === a)?.priceTPG, 175);
});

function signedFixture(id) {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({id}) });
  const signature = createHmac('sha256', createHmac('sha256', 'WebAppData').update(testToken).digest())
    .update([...params].map(([key, value]) => key + '=' + value).sort().join('\n')).digest('hex');
  params.set('hash', signature);
  return params.toString();
}

test('mounted Store API with signed fixture accounts and disposable Mongo', { timeout: 100000 }, async t => {
  const env = {
    ARENA_SIGNATURE_COMMERCE_ENABLED: 'true',
    ARENA_SIGNATURE_WALLET_ATOMIC_CUTOVER: 'verified',
    ARENA_SIGNATURE_TPG_PRICES: serialize,
    BOT_TOKEN: testToken
  };
  const before = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(before)) {
      if (value == null) delete process.env[key]; else process.env[key] = value;
    }
  });
  const mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1', args: ['--nounixsocket', '--setParameter', 'diagnosticDataCollectionEnabled=false'] } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  const donor = await User.create({ telegramId: 83120911, accountId: 'synthetic-furniture-owner', balance: 250.5 });
  const other = await User.create({ telegramId: 83120912, accountId: 'synthetic-furniture-other', balance: 10 });
  const app = express();
  app.use(express.json());
  app.use('/api/store', store);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/store/arena-signature';
  const call = async (path, opts = {}) => {
    const { user, account = user?.accountId, body } = opts;
    const headers = { 'content-type': 'application/json' };
    if (user) headers['x-telegram-init-data'] = signedFixture(user.telegramId);
    if (account) headers['x-tpc-account-id'] = account;
    const res = await fetch(base + path, { headers, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) });
    return { status: res.status, data: await res.json(), cache: res.headers.get('cache-control') };
  };
  const order = (user, itemId, idempotencyKey, expectedPrice = 175) =>
    call('/checkout', { user, body: { accountId: user.accountId, itemId, idempotencyKey, expectedPrice } });
  const equip = (user, itemId) => call('/equip', { user, body: { accountId: user.accountId, itemId } });

  assert.equal((await call('/catalog')).data.items.length, 10);
  delete process.env.ARENA_SIGNATURE_WALLET_ATOMIC_CUTOVER;
  assert.deepEqual((await call('/catalog')).data, { enabled: false, items: [] });
  assert.equal((await order(donor, a, randomUUID())).data.error, 'store_unavailable');
  process.env.ARENA_SIGNATURE_WALLET_ATOMIC_CUTOVER = 'verified';
  assert.equal((await call('/inventory')).status, 401);
  assert.equal((await call('/inventory', {user: donor, account: other.accountId})).data.error, 'account_mismatch');
  const first = await call('/inventory', {user: donor});
  assert.deepEqual(first.data.ownedSetIds, [midnight]);
  assert.equal(first.cache, 'private, no-store');
  assert.deepEqual((await call('/selection', {user: donor})).data, {
    accountId: donor.accountId, selectedSetId: midnight, ownedSetIds: [midnight], selectionMode: 'legacy'
  });
  assert.equal((await call('/selection')).status, 401);
  assert.equal((await equip(donor, a)).status, 403);
  assert.equal((await order(donor, a, randomUUID(), 1)).data.error, 'price_changed');
  assert.equal((await order(other, a, randomUUID())).data.error, 'insufficient_balance');
  const key = randomUUID();
  const [one, replay] = await Promise.all([order(donor, a, key), order(donor, a, key)]);
  assert.equal(one.status, 200);
  assert.equal(replay.status, 200);
  assert.equal(one.data.receiptId, replay.data.receiptId);
  assert.equal(one.data.balanceTPG, 75.5);
  assert.equal((await order(donor, b, key)).data.error, 'key_conflict');
  assert.equal((await order(donor, a, randomUUID())).data.error, 'already_owned');
  await User.updateOne({ _id: donor._id }, { $inc: { balance: 175 } });
  const race = await Promise.all([order(donor, b, randomUUID()), order(donor, b, randomUUID())]);
  assert.deepEqual(race.map(item => item.status).sort(), [200, 409]);
  assert.equal((await equip(donor, a)).data.selectedSetId, a);
  assert.equal((await call('/inventory', {user: donor})).data.selectedSetId, a);
  assert.equal((await call('/inventory', {user: other})).data.selectedSetId, midnight);
  assert.equal((await equip(other, a)).status, 403);
  const defaultEquipped = await equip(donor, midnight);
  assert.equal(defaultEquipped.data.selectedSetId, midnight);
  assert.equal(defaultEquipped.data.selectionMode, 'signature');
  const saved = await User.findById(donor._id).lean();
  assert.equal(saved.balance, 75.5);
  assert.equal(saved.transactions.length, 2);
  assert.equal(JSON.parse(saved.transactions[0].items[0]).price, 175);
  assert.equal((await User.findById(other._id).lean()).transactions.length, 0);
});
