import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { BASE_TPG, FRIEND_TPG, WELCOME_BONUS_ID, createWelcomeBonusSettlement, verifiedWelcomeSignupKey }
  from '../bot/utils/welcomeBonusSettlement.js';

const require = createRequire(new URL('../bot/package.json', import.meta.url));

test('isolated Welcome Bonus settlement rolls back a late failure and retries once', {
  skip: !process.env.WELCOME_TEST_MONGOD,
  timeout: 30000
}, async () => {
  const { MongoMemoryReplSet } = require('mongodb-memory-server');
  const { MongoClient, ObjectId } = createRequire(require.resolve('mongodb-memory-server-core'))('mongodb');
  const repl = await MongoMemoryReplSet.create({
    binary: { systemBinary: process.env.WELCOME_TEST_MONGOD },
    instanceOpts: [{ args: ['--nounixsocket'] }],
    replSet: { count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' }
  });
  const client = new MongoClient(repl.getUri());
  try {
    await client.connect();
    const db = client.db('welcome_settlement_atomic_fixture');
    const users = db.collection('users'), receipts = db.collection('welcome_bonus_receipts_v2');
    const signups = db.collection('welcome_bonus_verified_signups');
    const startsAt = Date.parse('2026-12-05T00:00:00Z'), now = startsAt + 5000;
    const [signup, inviter] = [new ObjectId(),new ObjectId()];
    const account = (id, index) => ({
      _id:id, accountId:'fixture-'+index, walletAddress:'synthetic-'+index, telegramId:50+index,
      createdAt:new Date(index ? startsAt-1000 : startsAt+100), marker:'untouched',
      balance:3, transactions:[{transactionId:'unrelated-'+index,amount:3}]
    });
    await users.insertMany([account(signup,0),account(inviter,1)]);
    await signups.insertOne({_id:verifiedWelcomeSignupKey(signup),provider:'telegram',
      completedAt:new Date(now-10),inviterId:inviter});

    const settings = {client,db,startsAt,cap:BASE_TPG+FRIEND_TPG,clock:()=>now};
    const worker = createWelcomeBonusSettlement(settings);
    await worker.initializeBudget();
    const snapshot = async () => ({
      wallet:await users.find({}).sort({_id:1}).toArray(),
      receipts:await receipts.find({}).sort({_id:1}).toArray(),
      proofs:await signups.find({}).sort({_id:1}).toArray()
    });
    const before = await snapshot();
    const walletWrites = [];
    // Execute the real second Wallet write, then fail before commit; all
    // credit, receipt and budget writes must be rolled back by MongoDB.
    const failingDb = { collection(name) {
      if (name !== 'users') return db.collection(name);
      return {
        findOne:(...args)=>users.findOne(...args),
        aggregate:(...args)=>users.aggregate(...args),
        async updateOne(filter, update, options) {
          const result = await users.updateOne(filter,update,options);
          assert.equal(options.session.inTransaction(),true);
          assert.equal(result.modifiedCount,1);
          walletWrites.push(String(filter._id));
          if (String(filter._id) === String(inviter)) throw new Error('fixture_late_failure');
          return result;
        }
      };
    }};
    await assert.rejects(createWelcomeBonusSettlement({...settings,db:failingDb}).settleAccount(signup),
      /fixture_late_failure/);
    assert.deepEqual(walletWrites,[String(signup),String(inviter)]);
    assert.deepEqual(await snapshot(),before,'late failure must roll back every synthetic credit');

    const results = await Promise.all(Array.from({length:3},()=>worker.settleAccount(signup)));
    assert.equal(results.filter(row=>row.base==='credited' && row.friend==='credited').length,1);
    assert.equal(results.filter(row=>row.base==='already_credited' && row.friend==='already_credited').length,2);
    const after = await snapshot();
    assert.deepEqual(after.proofs,before.proofs);
    for (const [kind,id,amount] of [['base',signup,BASE_TPG],['friend',inviter,FRIEND_TPG]]) {
      const booked = after.wallet.find(row=>String(row._id)===String(id));
      const receiptId = [WELCOME_BONUS_ID,kind,String(id)].join(':');
      const receipt = after.receipts.find(row=>row._id===receiptId);
      const [existing,mate] = booked.transactions;
      assert.equal(booked.balance,3+amount);
      assert.equal(booked.marker,'untouched');
      assert.equal(booked.transactions.length,2);
      assert.match(existing.transactionId,/^unrelated-/);
      assert.equal(String(receipt.recipient),String(id));
      assert.equal(receipt.amount,amount);
      assert.equal(mate.transactionId,receipt._id);
      assert.equal(mate.amount,receipt.amount);
      assert.deepEqual(mate.date,receipt.creditedAt);
    }
    assert.deepEqual(after.receipts.filter(row=>row._id.endsWith(':budget:pool')).map(row=>row.spent),
      [BASE_TPG+FRIEND_TPG]);
    assert.equal(after.receipts.length,3);
  } finally {
    await client.close();
    await repl.stop();
  }
});
