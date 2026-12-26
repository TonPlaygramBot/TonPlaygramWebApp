import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { careerStore } from '../routes/careerStore.js';
import User from '../models/User.js';
import { CAREER_PRODUCTS } from '../../webapp/src/games/tiranastreets-november/careerProducts.mjs';
import { CITY_PRODUCTS } from '../../webapp/src/games/tiranastreets-november/cityProducts.mjs';
import { ECONOMY_PROPERTIES } from '../../webapp/src/games/tiranastreets-november/street-career/cityEconomyDefinitions.mjs';

const offers = [...CAREER_PRODUCTS.values()];
const item = offers.find(
  (o) =>
    o.priceTPG > 0 && !o.rounds && CAREER_PRODUCTS.has('pack-' + o.weaponId)
);
const pack = CAREER_PRODUCTS.get('pack-' + item.weaponId);
const order = (offer) => ({
  itemId: offer.id,
  expectedPrice: offer.priceTPG,
  idempotencyKey: randomUUID()
});
test('all digital products have distinct safe prices and quantities', () => {
  assert.ok(offers.length > 23);
  assert.ok(
    offers.every(
      (o) =>
        o.label &&
        Number.isSafeInteger(o.priceTPG) &&
        o.priceTPG >= 0 &&
        Number.isSafeInteger(o.rounds) &&
        o.rounds >= 0
    )
  );
});
test('Career catalog has three upgrades per district and one unlock per home', () => {
  assert.equal(CITY_PRODUCTS.size, 18 + ECONOMY_PROPERTIES.length);
  for (const district of ['blloku','pazari','liqeni','piramida','lounge','racing']) {
    for (const [index, priceTPG] of [240,420,750].entries()) {
      const level = index + 1;
      const id = `city-${district}-${level}`;
      assert.deepEqual(CITY_PRODUCTS.get(id), {id,district,level,priceTPG});
      assert.equal(CAREER_PRODUCTS.has(id), false);
    }
  }
  for (const home of ECONOMY_PROPERTIES) {
    const id = `city-${home.id}-1`;
    assert.deepEqual(CITY_PRODUCTS.get(id), {id,district:home.id,level:1,priceTPG:home.price});
  }
});
test('Career checkout uses one signed wallet and atomically records delivery', async (t) => {
  const db = await MongoMemoryServer.create();
  t.after(async () => {
    await mongoose.disconnect();
    await db.stop();
  });
  await mongoose.connect(db.getUri());
  await User.init();
  const server = express()
    .use(express.json())
    .use(
      careerStore({
        verify: async (req) =>
          req.get('proof') === 'signed' ? { telegramId: 7731 } : null
      })
    )
    .listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const initial = item.priceTPG + pack.priceTPG * 2;
  const user = await User.create({ telegramId: 7731, balance: initial });
  const get = () => User.findById(user._id).lean();
  async function call(path, body, proof = 'signed', selected = user.accountId) {
    const r = await fetch(
      'http://127.0.0.1:' + server.address().port + '/' + path,
      {
        method: body ? 'POST' : 'GET',
        headers: {
          'x-tpc-account-id': selected,
          'Content-Type': 'application/json',
          proof
        },
        body: body
          ? JSON.stringify({ accountId: user.accountId, ...body })
          : undefined
      }
    );
    assert.match(r.headers.get('Cache-Control'), /no-store/);
    return { status: r.status, ...(await r.json()) };
  }
  const buy = (body) => call('checkout', body);
  await t.test(
    'unknown items, stale prices and unsigned/wrong accounts never debit',
    async () => {
      assert.equal((await call('inventory')).balanceTPG, initial);
      assert.equal((await call('checkout', order(item), 'none')).status, 401);
      assert.equal(
        (await call('inventory', null, 'signed', 'other')).status,
        409
      );
      assert.equal(
        (await buy({ ...order(item), accountId: 'other' })).status,
        409
      );
      assert.equal(
        (await buy({ ...order(item), expectedPrice: -4 })).error,
        'price_changed'
      );
      assert.equal((await buy({ ...order(item), itemId: 'nope' })).status, 400);
      assert.equal((await get()).balance, initial);
    }
  );
  await t.test(
    'concurrent retries unlock once and the ledger survives the next session',
    async () => {
      const request = order(item);
      const replies = await Promise.all(
        Array.from({ length: 8 }, () => buy(request))
      );
      assert.ok(
        replies.every(
          (r) => r.status === 200 && r.balanceTPG === initial - item.priceTPG
        ),
        JSON.stringify(replies)
      );
      assert.equal(new Set(replies.map((r) => r.receiptId)).size, 1);
      assert.deepEqual((await call('inventory')).ownedWeaponIds, [
        item.weaponId
      ]);
      assert.equal((await buy(order(item))).error, 'already_owned');
      assert.equal(
        (await buy({ ...order(pack), idempotencyKey: request.idempotencyKey }))
          .error,
        'key_conflict'
      );
      assert.equal((await get()).transactions.length, 1);
    }
  );
  await t.test(
    'pack remains recoverable until saved, stale acknowledgements cannot claim a second one',
    async () => {
      const request = order(pack);
      const first = await buy(request);
      assert.equal(first.pendingPack.rounds, pack.rounds);
      assert.deepEqual(
        (await call('inventory')).pendingPack,
        first.pendingPack
      );
      assert.equal((await buy(order(pack))).error, 'pack_pending');
      assert.equal((await buy(request)).receiptId, first.receiptId);
      const ack = () => call('received', { receiptId: first.receiptId });
      await ack();
      assert.equal((await buy(request)).pendingPack, null);
      const others = await Promise.all([buy(order(pack)), buy(order(pack))]);
      assert.equal(others.filter((o) => o.status === 200).length, 1);
      await ack();
      const latest = await call('inventory');
      assert.equal(
        latest.pendingPack.receiptId,
        others.find((o) => o.status === 200).receiptId
      );
      await call('received', { receiptId: latest.pendingPack.receiptId });
      assert.equal((await buy(order(pack))).error, 'insufficient_balance');
      const saved = await get();
      assert.equal(saved.balance, 0);
      assert.equal(saved.transactions.length, 3);
      assert.equal(
        saved.transactions.reduce((n, r) => n + r.amount, initial),
        0
      );
    }
  );
  await t.test('business upgrades and homes require signed ownership, exact prices and funds', async () => {
    const first = CITY_PRODUCTS.get('city-blloku-1');
    assert.deepEqual((await call('inventory')).cityBusinesses, {});
    assert.equal((await buy(order(first))).error, 'insufficient_balance');
    assert.equal((await call('checkout', order(first), 'none')).status, 401);
    assert.equal((await buy({...order(first),accountId:'other'})).error, 'account_mismatch');
    assert.equal((await buy({...order(first),expectedPrice:0})).error, 'price_changed');
    assert.equal((await buy(order(CITY_PRODUCTS.get('city-blloku-2')))).error, 'level_required');
    for (const itemId of ['city-blloku-0','city-blloku-4','city-home-lana-flat-2','city-$set-1']) {
      assert.equal((await buy({...order(first),itemId})).error, 'invalid_order');
    }
    assert.equal((await get()).transactions.length,3);
  });
  await t.test('one-level checkout debits once across retries, races and stale client snapshots', async () => {
    const first = CITY_PRODUCTS.get('city-blloku-1');
    const second = CITY_PRODUCTS.get('city-blloku-2');
    const third = CITY_PRODUCTS.get('city-blloku-3');
    const home = CITY_PRODUCTS.get('city-home-lana-flat-1');
    const budget = first.priceTPG + second.priceTPG + third.priceTPG + home.priceTPG;
    await User.updateOne({_id:user._id}, {$set:{balance:budget}});
    const request = {...order(first),level:3,district:'racing',balanceTPG:1e9,cityBusinesses:{racing:3}};
    const replies = await Promise.all(Array.from({length:6},()=>buy(request)));
    assert.ok(replies.every(r=>r.status===200&&r.balanceTPG===budget-first.priceTPG));
    assert.equal(new Set(replies.map(r=>r.receiptId)).size,1);
    assert.deepEqual((await call('inventory')).cityBusinesses,{blloku:1});
    assert.equal((await buy(order(first))).error,'already_owned');
    assert.equal((await buy(order(third))).error,'level_required');
    assert.equal((await buy({...order(home),idempotencyKey:request.idempotencyKey})).error,'key_conflict');
    const race = await Promise.all([buy(order(second)),buy(order(second))]);
    assert.equal(race.filter(r=>r.status===200).length,1);
    assert.deepEqual((await buy(order(third))).cityBusinesses,{blloku:3});
    const house = order(home);
    const unlocked = await buy(house);
    assert.deepEqual(unlocked.cityBusinesses, {blloku:3,'home-lana-flat':1});
    assert.equal(unlocked.balanceTPG,0);
    assert.equal((await buy(house)).receiptId,unlocked.receiptId);
    assert.equal((await buy(order(home))).error,'already_owned');
    assert.deepEqual((await buy(request)).cityBusinesses,unlocked.cityBusinesses);
    const saved = await get();
    assert.equal(saved.transactions.length,7);
    assert.equal(saved.transactions.slice(3).reduce((n,tx)=>n+tx.amount,budget),0);
    assert.equal(JSON.parse(saved.transactions.at(-1).items[0]).optionId,home.id);
    assert.deepEqual((await call('inventory')).ownedWeaponIds,[item.weaponId]);
  });
});
