import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { BASE_TPG, FRIEND_TPG, WELCOME_BONUS_ID, createWelcomeBonusSettlement, verifiedWelcomeSignupKey }
  from '../bot/utils/welcomeBonusSettlement.js';

const require = createRequire(new URL('../bot/package.json', import.meta.url));

test('isolated Welcome Bonus settlement rolls back a late failure and retries once', {
  skip: !process.env.WELCOME_TEST_MONGOD,
  timeout: 30000
}, async t => {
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

    await t.test('pre-campaign accounts receive at most one base and neither legacy nor unsigned new users are reclassified', async () => {
      const existingDb = client.db('welcome_settlement_existing_fixture');
      const existingUsers = existingDb.collection('users');
      const oldMarkerLedger = existingDb.collection('welcome_campaign_ledger');
      const existingProofs = existingDb.collection('welcome_bonus_verified_signups');
      const existingReceipts = existingDb.collection('welcome_bonus_receipts_v2');
      const [unpaid,legacy,newUnsigned,priorVerified] = Array.from({length:4},()=>new ObjectId());
      await existingUsers.insertMany([
        {...account(unpaid,2),createdAt:new Date(startsAt-100)},
        {...account(legacy,3),createdAt:new Date(startsAt-100)},
        {...account(newUnsigned,4),createdAt:new Date(startsAt)},
        {...account(priorVerified,5),createdAt:new Date(startsAt-100)}
      ]);
      await oldMarkerLedger.insertOne({_id:WELCOME_BONUS_ID+':'+String(legacy),signup:BASE_TPG});
      await existingProofs.insertOne({_id:verifiedWelcomeSignupKey(priorVerified),provider:'telegram',
        completedAt:new Date(startsAt-50),inviterId:unpaid});
      const proofBefore=await existingProofs.findOne({});
      const existingWorker=createWelcomeBonusSettlement({...settings,db:existingDb});
      await existingWorker.initializeBudget();
      const [first,duplicate,oldMarker,unverified,proofOutside] = await Promise.all([
        existingWorker.settleAccount(unpaid),existingWorker.settleAccount(unpaid),
        existingWorker.settleAccount(legacy),existingWorker.settleAccount(newUnsigned),
        existingWorker.settleAccount(priorVerified)
      ]);
      assert.deepEqual([first.base,duplicate.base].sort(),['already_credited','credited']);
      for (const result of [first,duplicate,oldMarker,unverified,proofOutside]) {
        assert.equal(result.friend,'not_eligible');
      }
      assert.equal(oldMarker.base,'already_credited');
      assert.equal(unverified.base,'not_eligible');
      assert.equal(proofOutside.base,'not_eligible');
      const receiptId=[WELCOME_BONUS_ID,'base',String(unpaid)].join(':');
      const receipt=await existingReceipts.findOne({_id:receiptId});
      assert.equal(receipt.reason,'existing');
      const booked=await existingUsers.findOne({_id:unpaid});
      assert.equal(booked.balance,3+BASE_TPG);
      assert.equal(booked.transactions.length,2);
      assert.equal(booked.transactions[1].transactionId,receiptId);
      const unaffected=await existingUsers.find({_id:{$in:[legacy,newUnsigned,priorVerified]}}).toArray();
      assert.equal(unaffected.length,3);
      assert.ok(unaffected.every(row=>row.balance===3 && row.transactions.length===1));
      assert.deepEqual(await existingProofs.findOne({}),proofBefore);
      assert.equal(await existingReceipts.countDocuments({kind:'friend'}),0);
      assert.equal(await existingReceipts.countDocuments({kind:'base'}),1);
      assert.equal((await existingReceipts.findOne({_id:WELCOME_BONUS_ID+':budget:pool'})).spent,BASE_TPG);
    });


    await t.test('competing signup/referral pairs cannot both settle against a cap for one pair', async () => {
      const cappedDb=client.db('welcome_settlement_cap_fixture');
      const cappedUsers=cappedDb.collection('users');
      const cappedProofs=cappedDb.collection('welcome_bonus_verified_signups');
      const cappedReceipts=cappedDb.collection('welcome_bonus_receipts_v2');
      const pairs=Array.from({length:2},()=>({newId:new ObjectId(),inviterId:new ObjectId()}));
      await cappedUsers.insertMany(pairs.flatMap(({newId,inviterId},i)=>[
        account(newId,i*2),account(inviterId,i*2+1)
      ]));
      await cappedProofs.insertMany(pairs.map(({newId,inviterId})=>({
        _id:verifiedWelcomeSignupKey(newId),provider:'telegram',
        completedAt:new Date(now-10),inviterId
      })));
      const proofsBefore=await cappedProofs.find({}).sort({_id:1}).toArray();
      const cappedWorker=createWelcomeBonusSettlement({...settings,db:cappedDb,cap:BASE_TPG+FRIEND_TPG});
      await cappedWorker.initializeBudget();

      const outcomes=await Promise.all(pairs.map(({newId})=>cappedWorker.settleAccount(newId)));
      const winner=outcomes.findIndex(row=>row.base==='credited');
      assert.notEqual(winner,-1);
      const loser=1-winner;
      assert.deepEqual(outcomes[winner],{base:'credited',friend:'credited'});
      assert.deepEqual(outcomes[loser],{base:'budget_reached',friend:'not_eligible'});
      assert.deepEqual(await cappedWorker.settleAccount(pairs[loser].newId),outcomes[loser]);

      const expectedBaseId=[WELCOME_BONUS_ID,'base',String(pairs[winner].newId)].join(':');
      const expectedFriendId=[WELCOME_BONUS_ID,'friend',String(pairs[winner].inviterId)].join(':');
      const budgetId=[WELCOME_BONUS_ID,'budget','pool'].join(':');
      const docs=await cappedReceipts.find({}).toArray();
      assert.deepEqual(docs.map(row=>row._id).sort(),[expectedBaseId,expectedFriendId,budgetId].sort());
      assert.equal(docs.find(row=>row._id===budgetId).spent,BASE_TPG+FRIEND_TPG);
      for(const [index,pair] of pairs.entries()) {
        for(const [id,expectedReceipt,amount] of [[pair.newId,expectedBaseId,BASE_TPG],
            [pair.inviterId,expectedFriendId,FRIEND_TPG]]) {
          const row=await cappedUsers.findOne({_id:id});
          assert.equal(row.balance,3+(index===winner?amount:0));
          assert.equal(row.transactions.length,index===winner?2:1);
          if(index===winner) assert.equal(row.transactions.at(-1).transactionId,expectedReceipt);
          assert.equal(row.marker,'untouched');
        }
      }
      assert.deepEqual(await cappedProofs.find({}).sort({_id:1}).toArray(),proofsBefore);
    });


    await t.test('current policy settles the base but records no inviter reward when the cap fits only the base', async () => {
      const limitedDb=client.db('welcome_settlement_base_only_fixture');
      const limitedUsers=limitedDb.collection('users');
      const limitedProofs=limitedDb.collection('welcome_bonus_verified_signups');
      const limitedReceipts=limitedDb.collection('welcome_bonus_receipts_v2');
      const [newId,inviterId]=[new ObjectId(),new ObjectId()];
      await limitedUsers.insertMany([account(newId,0),account(inviterId,1)]);
      await limitedProofs.insertOne({_id:verifiedWelcomeSignupKey(newId),provider:'telegram',
        completedAt:new Date(now-10),inviterId});
      const proofBefore=await limitedProofs.findOne({});
      const inviterBefore=await limitedUsers.findOne({_id:inviterId});
      const limitedWorker=createWelcomeBonusSettlement({...settings,db:limitedDb,cap:BASE_TPG});
      await limitedWorker.initializeBudget();

      assert.deepEqual(await limitedWorker.settleAccount(newId),{base:'credited',friend:'budget_reached'});
      const firstSnapshot={
        newcomer:await limitedUsers.findOne({_id:newId}),
        inviter:await limitedUsers.findOne({_id:inviterId}),
        receipts:await limitedReceipts.find({}).sort({_id:1}).toArray()
      };
      assert.equal(firstSnapshot.newcomer.balance,3+BASE_TPG);
      assert.equal(firstSnapshot.newcomer.transactions.length,2);
      assert.deepEqual(firstSnapshot.inviter,inviterBefore);
      assert.deepEqual(await limitedProofs.findOne({}),proofBefore);
      const base=firstSnapshot.receipts.find(row=>row.kind==='base');
      const budget=firstSnapshot.receipts.find(row=>row._id===WELCOME_BONUS_ID+':budget:pool');
      assert.equal(firstSnapshot.receipts.length,2);
      assert.equal(firstSnapshot.newcomer.transactions[1].transactionId,base._id);
      assert.equal(budget.spent,BASE_TPG);

      assert.deepEqual(await limitedWorker.settleAccount(newId),{base:'already_credited',friend:'budget_reached'});
      assert.deepEqual(await limitedUsers.findOne({_id:newId}),firstSnapshot.newcomer);
      assert.deepEqual(await limitedUsers.findOne({_id:inviterId}),firstSnapshot.inviter);
      assert.deepEqual(await limitedReceipts.find({}).sort({_id:1}).toArray(),firstSnapshot.receipts);
    });

  } finally {
    await client.close();
    await repl.stop();
  }
});
