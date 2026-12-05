import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { redeemStagedGift } from '../bot/utils/stagedGiftRedemption.js';

test('staged gift redemption cannot open a Mongo collection outside its guards', async () => {
  const client = { options: { hosts: [{ host: 'private.example' }] }, db: () => assert.fail('database opened') };
  const result = await redeemStagedGift({ client, database: 'live', accountId: 'owner', giftId: 'gift' });
  assert.equal(result.status, 503);
});

test('real disposable replica set: concurrent retries redeem once without losing other receipt rows',
  { skip: !process.env.RUN_STAGED_GIFT_MONGO }, async () => {
    const requireBot = createRequire(new URL('../bot/package.json', import.meta.url));
    const { MongoClient } = requireBot('mongodb');
    const client = new MongoClient('mongodb://127.0.0.1:27349/?replicaSet=giftTest');
    const database = 'gift_redemption_test_' + randomUUID().replaceAll('-', '');
    await client.connect();
    const db = client.db(database);
    const users = db.collection('users');
    const owner = 'synthetic-owner';
    const giftId = 'synthetic-gift';
    try {
      await users.insertMany([
        { accountId: owner, telegramId: 70001, balance: 70,
          gifts: [{ _id: giftId, gift: 'rose', price: 100, tier: 1 }, { _id: 'untouched', price: 20 }],
          transactions: [{ transactionId: 'prior', amount: 4 }, { giftId, type: 'gift-receive', status: 'pending', amount: 0 }], note: 'keep' },
        { accountId: 'synthetic-other', telegramId: 70002, balance: 30, gifts: [], transactions: [] }
      ]);
      const request = { client, database, accountId: owner, giftId, ownsSignedAccount: (row) => row.telegramId === 70001 };
      assert.equal((await redeemStagedGift({ ...request, ownsSignedAccount: () => false })).status, 403);
      const [results] = await Promise.all([
        Promise.all(Array.from({ length: 8 }, () => redeemStagedGift(request))),
        users.updateOne({ accountId: owner }, {
          $inc: { balance: 7 }, $push: { transactions: { transactionId: 'parallel', amount: 7 } }
        })
      ]);
      assert.equal(results.filter((r) => r.status === 200 && r.replay === false).length, 1);
      assert.equal(results.filter((r) => r.status === 200 && r.replay === true).length, 7);
      assert.equal(new Set(results.map((r) => r.transaction.transactionId)).size, 1);
      const after = await users.findOne({ accountId: owner });
      assert.equal(after.balance, 157); // 70 persisted + 7 parallel + legacy 90 and -10 history legs.
      assert.equal(after.gifts.length, 1);
      assert.equal(after.gifts[0]._id, 'untouched');
      assert.deepEqual(after.transactions.map((x) => x.amount).sort((a, b) => a - b), [-10, 4, 7, 90]);
      assert.equal(after.note, 'keep');
      assert.equal((await users.findOne({ accountId: 'synthetic-other' })).balance, 30);
      await users.updateOne({ accountId: owner }, { $push: { gifts: { _id: 'external', price: 50, nftTokenId: 'synthetic' } } });
      assert.equal((await redeemStagedGift({ ...request, giftId: 'external' })).error, 'external_gift_outside_sandbox');
      assert.equal((await users.findOne({ accountId: owner })).balance, 157);
    } finally {
      await db.dropDatabase();
      await client.close();
    }
  });
