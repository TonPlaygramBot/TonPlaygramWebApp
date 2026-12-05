import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { BASE_TPG, FRIEND_TPG, WELCOME_BONUS_ID, createWelcomeBonusSettlement, verifiedWelcomeSignupKey }
  from '../bot/utils/welcomeBonusSettlement.js';

const require = createRequire(new URL('../bot/package.json', import.meta.url));

test('concurrent settlement retries remain read-only for previously paid and inconsistent signup pairs', {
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
  const client = new MongoClient(repl.getUri(), { monitorCommands: true });
  try {
    await client.connect();
    const db = client.db('welcome_settlement_retry_fixture');
    const users = db.collection('users'), receipts = db.collection('welcome_bonus_receipts_v2');
    const proofs = db.collection('welcome_bonus_verified_signups');
    const start = Date.parse('2026-12-05T00:00:00Z'), now = start + 5000;
    const [paid, inviter, review, badInviter] = Array.from({length:4}, () => new ObjectId());
    const key = (kind, id) => [WELCOME_BONUS_ID,kind,String(id)].join(':');
    const walletEntry = (kind, id, amount) => ({
      transactionId: key(kind,id), type:'airdrop', token:'TPG', status:'delivered',
      category: kind === 'base' ? 'welcome_signup' : 'welcome_referral',
      amount, date: new Date(now-30), detail: WELCOME_BONUS_ID
    });
    const account = (id, i, alreadyPaid) => ({
      _id:id, accountId:'fixture-'+i, walletAddress:'synthetic-'+i, telegramId:50+i,
      createdAt:new Date(i % 2 ? start-1000 : start+100), marker:'untouched',
      balance:alreadyPaid?.amount ?? 0, transactions:alreadyPaid?[alreadyPaid]:[]
    });
    await users.insertMany([
      account(paid,0,walletEntry('base',paid,BASE_TPG)),
      account(inviter,1,walletEntry('friend',inviter,FRIEND_TPG)),
      account(review,2), account(badInviter,3)
    ]);
    await proofs.insertMany([[paid,inviter],[review,badInviter]].map(([id,inviterId]) => ({
      _id:verifiedWelcomeSignupKey(id), provider:'telegram', inviterId, completedAt:new Date(now-40)
    })));
    const receipt = (kind,id,amount,reason) => ({
      _id:key(kind,id), kind, recipient:id, amount, reason, creditedAt:new Date(now-30)
    });
    await receipts.insertMany([
      {_id:key('budget','pool'),spent:BASE_TPG+FRIEND_TPG},
      receipt('base',paid,BASE_TPG,'verified_signup'),
      receipt('friend',inviter,FRIEND_TPG,'referred_verified_signup'),
      {...receipt('friend',badInviter,FRIEND_TPG,'referred_verified_signup'), recipient:inviter}
    ]);
    const snapshot = async () => [
      await users.find({}).sort({_id:1}).toArray(),
      await receipts.find({}).sort({_id:1}).toArray()
    ];
    const before = await snapshot();
    const worker = createWelcomeBonusSettlement({
      client, db, startsAt:start, cap:BASE_TPG*10+FRIEND_TPG, clock:()=>now
    });
    const observed = [];
    const monitor = event => {
      if (event.databaseName === db.databaseName) observed.push(event.commandName);
    };
    client.on('commandStarted', monitor);
    const calls = Array.from({length:8}, (_, i) => worker.settleAccount(i%2 ? review : paid));
    const results = await Promise.all(calls);
    client.off('commandStarted', monitor);
    for (const [i,result] of results.entries()) {
      assert.deepEqual(result,i%2
        ? {base:'blocked_by_receipt_review',friend:'receipt_review_required'}
        : {base:'already_credited',friend:'already_credited'});
    }
    assert.ok(observed.includes('find'), 'real worker must read the replica set');
    assert.ok(!observed.some(command => ['insert','update','delete','findAndModify','bulkWrite'].includes(command)),
      'retry/review paths must emit no data-write commands');
    assert.deepEqual(await snapshot(),before);
  } finally {
    await client.close();
    await repl.stop();
  }
});
