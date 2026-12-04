import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {BASE_TPG, DEADLINE, WELCOME_BONUS_ID, createWelcomeBonusSettlement, verifiedWelcomeSignupKey} from '../bot/utils/welcomeBonusSettlement.js';

const require=createRequire(new URL('../bot/package.json',import.meta.url));
const START=Date.parse('2026-12-04T00:00:00Z');
const existing={accountId:'existing',googleId:'fixture-existing',walletAddress:'fixture-old-wallet',createdAt:new Date(START-100),balance:800};
const recent=i=>({accountId:'new-'+i,telegramId:1000+i,walletAddress:'fixture-new-wallet-'+i,createdAt:new Date(START+10),balance:0});

test('welcome settlement with isolated Mongo: catch-up, signed-join proof, parallel retries and cap', {skip:!process.env.WELCOME_TEST_MONGOD}, async()=>{
  const {MongoMemoryReplSet}=require('mongodb-memory-server');
  const {MongoClient,ObjectId}=createRequire(require.resolve('mongodb-memory-server-core'))('mongodb');
  const repl=await MongoMemoryReplSet.create({binary:{systemBinary:process.env.WELCOME_TEST_MONGOD},instanceOpts:[{args:['--nounixsocket']}],replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}});
  const client=new MongoClient(repl.getUri());
  try{
    await client.connect();
    const db=client.db('welcome_bonus_fixture'), users=db.collection('users'), signs=db.collection('welcome_bonus_verified_signups');
    const [old,other,new1,new2,stub,legacy,late,raw,capped,banned]=Array.from({length:10},()=>new ObjectId());
    await users.insertMany([
      {...existing,_id:old},
      {...existing,_id:other,accountId:'other',googleId:'fixture-other',walletAddress:'fixture-other-wallet',balance:0},
      {...recent(1),_id:new1},{...recent(2),_id:new2},{...recent(3),_id:stub,walletAddress:null},
      {...existing,_id:legacy,accountId:'legacy',googleId:'fixture-legacy',walletAddress:'fixture-legacy-wallet',balance:BASE_TPG,transactions:[{
        amount:BASE_TPG,detail:WELCOME_BONUS_ID,category:'welcome_signup',token:'TPG',status:'delivered'
      }]},
      {...recent(4),_id:late},{...recent(5),_id:raw,referredBy:'unverified'},
      {...recent(6),_id:capped},{...recent(7),_id:banned,isBanned:true}
    ]);
    let now=START+500;
    const service=createWelcomeBonusSettlement({client,db,startsAt:START,cap:20000,clock:()=>now});
    const maxId=(await users.find({}).sort({_id:-1}).limit(1).next())._id;
    const preview=await service.previewExistingBatch({maxId});
    assert.deepEqual(preview,{scanned:3,eligible:2,alreadyCredited:1,balanceReview:0,neededTPG:10000,nextAfter:null});
    assert.equal((await users.findOne({_id:old})).balance,800);
    assert.equal(await db.collection('welcome_bonus_receipts_v2').countDocuments(),0);
    await service.initializeBudget();
    await signs.insertMany([
      {_id:verifiedWelcomeSignupKey(new1),completedAt:new Date(START+300),inviterId:old},
      {_id:verifiedWelcomeSignupKey(new2),completedAt:new Date(START+300),inviterId:old},
      {_id:verifiedWelcomeSignupKey(capped),completedAt:new Date(START+300)},
      {_id:verifiedWelcomeSignupKey(banned),completedAt:new Date(START+300),inviterId:old},
      {_id:verifiedWelcomeSignupKey(late),completedAt:new Date(DEADLINE),inviterId:old}
    ]);
    assert.equal((await service.settleAccount(legacy)).base,'already_credited');
    for(const id of [stub,late,raw,banned]) assert.equal((await service.settleAccount(id)).base,'not_eligible');
    const results=await Promise.all([old,old,new1,new2,new1,new2,old].map(id=>service.settleAccount(id)));
    assert.equal(results.filter(r=>r.base==='credited').length,3);
    assert.equal(results.filter(r=>r.friend==='credited').length,1);
    assert.equal((await users.findOne({_id:old})).balance,10800);
    assert.equal((await users.findOne({_id:new1})).balance,5000);
    assert.equal((await users.findOne({_id:new2})).balance,5000);
    assert.equal((await service.settleAccount(capped)).base,'budget_reached');
    assert.equal((await users.findOne({_id:capped})).balance,0);
    const paid=await db.collection('welcome_bonus_receipts_v2').find({amount:BASE_TPG}).toArray();
    assert.equal(paid.length,4);
    assert.equal((await users.findOne({_id:old})).transactions.length,2);
    assert.equal((await service.settleAccount(other)).base,'budget_reached');
    now=DEADLINE;
    assert.equal((await service.settleAccount(late)).base,'not_eligible');
  } finally {await client.close();await repl.stop();}
});
