import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parseWelcomePreflightOptions, readExistingWelcomePreflight } from '../bot/utils/welcomeExistingPreflight.js';
import { WELCOME_BONUS_ID, verifiedWelcomeSignupKey } from '../bot/utils/welcomeBonusSettlement.js';

const require = createRequire(new URL('../bot/package.json', import.meta.url));
const now = Date.parse('2026-12-05T10:32:00Z');
const start = '2026-12-01T00:00:00Z';
const startsAt = Date.parse(start);

test('operator inputs require a UTC campaign start, explicit cap and a hard scan bound', () => {
  const env = { WELCOME_BONUS_STARTS_AT:start, WELCOME_PREFLIGHT_CAP_TPG:'100000' };
  assert.deepEqual(parseWelcomePreflightOptions(env,now), { startsAt,now,cap:100000,maxRows:2000 });
  assert.throws(()=>parseWelcomePreflightOptions({...env,WELCOME_PREFLIGHT_CAP_TPG:'4.5'}, now));
  assert.throws(()=>parseWelcomePreflightOptions({...env,WELCOME_PREFLIGHT_MAX_ROWS:'10001'}, now));
  assert.throws(()=>parseWelcomePreflightOptions({...env,WELCOME_BONUS_STARTS_AT:'2026-12-22T00:00:00Z'}, now));
});

test('snapshot preflight counts unpaid, legacy, complete, invalid and partial cohorts without writes', {
  skip: !process.env.WELCOME_TEST_MONGOD
},async () => {
  const { MongoMemoryReplSet } = require('mongodb-memory-server');
  const { MongoClient, ObjectId } = createRequire(require.resolve('mongodb-memory-server-core'))('mongodb');
  const repl = await MongoMemoryReplSet.create({
    binary:{systemBinary:process.env.WELCOME_TEST_MONGOD},
    instanceOpts:[{args:['--nounixsocket']}],
    replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}
  });
  const client = new MongoClient(repl.getUri(),{monitorCommands:true});
  try {
    await client.connect();
    const db = client.db('welcome_aggregate_fixture'), users = db.collection('users');
    const txOld = {status:'delivered', token:'TPG', category:'welcome_signup', amount:5000, detail:WELCOME_BONUS_ID};
    const id = n => new ObjectId(n.toString(16).padStart(24,'0'));
    const row = (n, overrides={}) => ({
      _id:id(n), accountId:'fixture-user-'+n, walletAddress:'fixture-wallet-'+n, telegramId:n+100,
      createdAt:new Date(startsAt-5000), balance:12, ...overrides
    });
    await users.insertMany([
      row(1), row(2), row(3), row(4,{transactions:[txOld]}), row(5,{balance:'needs-review'}),
      row(6,{walletAddress:''}), row(7,{isBanned:true}), row(8), row(9,{createdAt:new Date(startsAt+5000)})
    ]);
    await db.collection('welcome_bonus_verified_signups').insertOne({_id:verifiedWelcomeSignupKey(id(8)),completedAt:new Date(startsAt+6000)});
    await db.collection('welcome_bonus_receipts_v2').insertMany([
      {_id:`${WELCOME_BONUS_ID}:base:${id(2)}`,kind:'base',recipient:id(2),amount:5000,creditedAt:new Date(startsAt+1)},{_id:`${WELCOME_BONUS_ID}:budget:pool`,spent:15000}
    ]);
    await db.collection('welcome_campaign_ledger').insertOne({_id:`${WELCOME_BONUS_ID}:${id(3)}`,signup:5000});
    const observed = [];
    client.on('commandStarted',event=>observed.push(event.commandName));
    const run = async (overrides={}) => {
      const session = client.startSession({snapshot:true});
      try {
        return await readExistingWelcomePreflight({db,session,startsAt,now,cap:100000,maxRows:10,pageSize:2,...overrides});
      } finally { await session.endSession(); }
    };
    const full=await run();
    assert.deepEqual(full, { campaign:WELCOME_BONUS_ID,asOf:new Date(now).toISOString(),cohortCreatedBefore:new Date(startsAt).toISOString(),scanLimit:10,scanComplete:true,
      scanned:8,eligible:1,alreadyCredited:3,balanceReview:1,receiptReview:0,excluded:3,existingBaseTPG:5000,existingBaseTPGIncludingBalanceReview:10000,
      capTPG:100000,remainingTPG:85000,budgetCheck:'balance_review_required',
      scope:'existing accounts only; excludes future signup or referral liability',activation:false });
    assert.equal((await run({cap:22000})).budgetCheck,'balance_review_required');
    assert.equal((await run({cap:19000})).budgetCheck,'insufficient_for_existing');
    assert.equal((await run({cap:14000})).budgetCheck,'budget_overrun');
    const limited=await run({maxRows:1});
    assert.equal(limited.scanComplete,false);
    assert.equal(limited.budgetCheck,'partial_scan');
    assert.equal(limited.scanned,1);
    assert.equal(limited.existingBaseTPG,null);
    assert.equal(limited.existingBaseTPGIncludingBalanceReview,null);
    assert.equal(limited.remainingTPG,null);
    // A snapshot timeout after the user page but before its receipt join
    // must not declare that page complete or count its rows as unpaid.
    const fakeTime = [0,0,0,0,0,0,0,10];
    const timed=await run({maxDurationMs:10,clock:()=>fakeTime.shift()??10});
    assert.equal(timed.scanComplete,false);
    assert.equal(timed.budgetCheck,'partial_scan');
    assert.equal(timed.scanned,0);
    assert.equal(timed.eligible,0);
    const nonSnapshot = client.startSession();
    try {
      await assert.rejects(readExistingWelcomePreflight({ db,session:nonSnapshot,startsAt,now,cap:100000,maxRows:10 }),
        /invalid preflight inputs/);
    } finally { await nonSnapshot.endSession(); }
    assert.ok(!JSON.stringify(full).includes('fixture-user'));
    assert.ok(observed.includes('find'));
    assert.ok(observed.every(command=>['find','endSessions'].includes(command)),JSON.stringify(observed));

    const receiptId = `${WELCOME_BONUS_ID}:base:${id(2)}`;
    const poolId = `${WELCOME_BONUS_ID}:budget:pool`;
    const receipts = db.collection('welcome_bonus_receipts_v2');
    const assertUnpublished = (result, check) => {
      assert.equal(result.scanComplete,true);
      assert.equal(result.budgetCheck,check);
      assert.equal(result.existingBaseTPG,null);
      assert.equal(result.existingBaseTPGIncludingBalanceReview,null);
      assert.equal(result.remainingTPG,null);
      assert.equal(result.activation,false);
      assert.ok(observed.includes('find'));
      assert.ok(observed.every(command=>['find','endSessions'].includes(command)),JSON.stringify(observed));
    };
    // A wrong recipient under the expected key does not count as paid or unpaid.
    await receipts.updateOne({_id:receiptId},{ $set:{recipient:id(1)} });
    observed.length=0;
    const badReceipt = await run();
    assertUnpublished(badReceipt,'receipt_review_required');
    assert.equal(badReceipt.receiptReview,1);
    assert.equal(badReceipt.alreadyCredited,2);
    assert.equal(badReceipt.eligible,1);
    await receipts.updateOne({_id:receiptId},{ $set:{recipient:id(2)} });

    // Verified in-scope debits alone can contradict the reported pool spend.
    await receipts.updateOne({_id:poolId},{ $set:{spent:4999} });
    observed.length=0;
    assertUnpublished(await run(),'budget_below_receipt_floor');
    await receipts.updateOne({_id:poolId},{ $set:{spent:9999} });
    const bannedReceiptId = `${WELCOME_BONUS_ID}:base:${id(7)}`;
    await receipts.insertOne({_id:bannedReceiptId,kind:'base',recipient:id(7),amount:5000,creditedAt:new Date(startsAt+1)});
    observed.length=0;
    assertUnpublished(await run(),'budget_below_receipt_floor');
    await receipts.deleteOne({_id:bannedReceiptId});
    await receipts.updateOne({_id:poolId},{ $set:{spent:15000} });

    // A noncanonical ID after the cohort cutoff is out of scope; a pre-start
    // noncanonical ID makes pagination and historical credit joins unsafe.
    await users.insertOne(row(10,{_id:'after-cutoff',createdAt:new Date(startsAt+1)}));
    observed.length=0;
    assert.equal((await run()).budgetCheck,'balance_review_required');
    assert.ok(observed.every(command=>['find','endSessions'].includes(command)),JSON.stringify(observed));
    await users.insertOne(row(11,{_id:11}));
    observed.length=0;
    const mixed=await run({pageSize:1});
    assert.equal(mixed.budgetCheck,'noncanonical_account_ids');
    assert.equal(mixed.scanComplete,false);
    assert.equal(mixed.scanned,0);
    assert.equal(mixed.remainingTPG,null);
    assert.equal(mixed.activation,false);
    assert.deepEqual(observed.filter(command=>command!=='endSessions'),['find']);
  } finally {
    await client.close();
    await repl.stop();
  }
});

test('incomplete snapshot retains its input bounds without publishing spendable amounts', async () => {
  const row = {_id:'fixture-object-id', accountId:'private-fixture-account', walletAddress:'private-fixture-wallet',
    telegramId:42, createdAt:new Date(startsAt-1), balance:12};
  const rows = [row, {...row,_id:'next-page-id'}];
  const db = { collection(name) { return {
    async findOne() {
      return name === 'welcome_bonus_receipts_v2' ? {spent:12} : null;
    },
    find() { return {
      sort() { return this; },
      limit() { return this; },
      async toArray() { return name === 'users' ? rows : []; }
    }; }
  }; } };
  const opts = {db,session:{snapshotEnabled:true},startsAt,now,cap:100000,maxRows:1};
  const partial = await readExistingWelcomePreflight(opts);
  assert.equal(partial.cohortCreatedBefore, new Date(startsAt).toISOString());
  assert.equal(partial.scanLimit, 1);
  assert.equal(partial.scanned, 1);
  assert.equal(partial.eligible, 1);
  assert.equal(partial.scanComplete, false);
  assert.equal(partial.budgetCheck, 'partial_scan');
  assert.equal(partial.existingBaseTPG, null);
  assert.equal(partial.existingBaseTPGIncludingBalanceReview, null);
  assert.equal(partial.remainingTPG, null);
  assert.equal(partial.capTPG, opts.cap);
  assert.equal(partial.activation, false);
  assert.doesNotMatch(JSON.stringify(partial), /private-fixture|fixture-object-id/);

  rows.pop();
  const complete = await readExistingWelcomePreflight(opts);
  assert.equal(complete.scanComplete, true);
  assert.equal(complete.budgetCheck, 'covers_existing_only');
  assert.equal(complete.existingBaseTPG, complete.existingBaseTPGIncludingBalanceReview);
  assert.equal(complete.remainingTPG, opts.cap - 12);
  assert.equal(complete.activation, false);
});
