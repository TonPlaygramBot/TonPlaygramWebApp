import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createWelcomeGoogleIntent, recordWelcomeGoogleSignup } from '../bot/utils/welcomeGoogleSignup.js';

const rootRequire = createRequire(new URL('../bot/package.json', import.meta.url));
const now = Date.parse('2026-12-05T08:00:00Z'), startsAt = now - 1000;
const validBrowser = 'A'.repeat(43), otherBrowser = 'B'.repeat(43);

test('Google intent rollback and concurrent signup attribution are atomic', {skip:!process.env.WELCOME_TEST_MONGOD},async()=>{
  const {MongoMemoryReplSet}=rootRequire('mongodb-memory-server');
  const {MongoClient}=createRequire(rootRequire.resolve('mongodb-memory-server-core'))('mongodb');
  const repl=await MongoMemoryReplSet.create({binary:{systemBinary:process.env.WELCOME_TEST_MONGOD},
    instanceOpts:[{args:['--nounixsocket']}],replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}});
  const client=new MongoClient(repl.getUri());
  try {
    await client.connect();
    const db=client.db('welcome_google_fixture');
    const users=db.collection('users'), proofs=db.collection('welcome_bonus_verified_signups'),
      intents=db.collection('welcome_bonus_google_intents');
    await users.createIndex({googleId:1},{unique:true});
    await db.createCollection('welcome_bonus_verified_signups');
    await db.createCollection('welcome_bonus_google_intents');
    // Deliberately omit production TTL index: simulated campaign test times are historical.
    const old={_id:'old',accountId:'account-old',googleId:'id-old',walletAddress:'fixture-old',
      createdAt:new Date(startsAt-100),referralCode:'friend',balance:97};
    await users.insertOne(old);
    const issue=()=>createWelcomeGoogleIntent({db,browserSessionId:validBrowser,referralCode:'friend',now,startsAt});
    const first=async (label,token,{fail=false,browserSessionId=validBrowser}={})=>{
      const session=client.startSession();
      try {
        return await session.withTransaction(async()=>{
          const googleId='id-'+label;
          const previous=await users.findOne({googleId},{session});
          if(previous)return 'existing';
          const account={_id:label,accountId:'account-'+label,googleId,walletAddress:'fixture-'+label,
            createdAt:new Date(now),balance:563};
          await users.insertOne(account,{session});
          const r=await recordWelcomeGoogleSignup({db,session,account,verifiedGoogleId:googleId,
            browserSessionId,intentToken:token,now,startsAt});
          assert.equal(r,'recorded');
          if(fail)throw new Error('fixture rollback');
          return r;
        });
      } finally {
        await session.endSession();
      }
    };

    const token=await issue();
    assert.ok(token);
    await assert.rejects(first('failed',token,{fail:true}),/fixture rollback/);
    assert.equal(await intents.countDocuments(),1);
    assert.equal(await proofs.countDocuments(),0);
    assert.equal(await users.findOne({_id:'failed'}),null);
    assert.equal(await first('other-browser',token,{browserSessionId:otherBrowser}),'recorded');
    assert.equal(await intents.countDocuments(),1);
    assert.equal(await proofs.countDocuments({inviterId:null}),1);

    const results=await Promise.all(['race-a','race-b','race-c'].map(label=>first(label,token)));
    assert.deepEqual(results,['recorded','recorded','recorded']);
    assert.equal(await intents.countDocuments(),0);
    assert.equal(await proofs.countDocuments({inviterId:'old'}),1);
    assert.equal(await proofs.countDocuments({inviterId:null}),3);
    const newToken=await issue();
    assert.equal(await first('race-a',newToken),'existing');
    assert.equal(await intents.countDocuments(),1);
    assert.equal(await proofs.countDocuments(),4);
    assert.equal(await users.countDocuments({balance:563}),4);
    assert.equal((await users.findOne({_id:'old'})).balance,97);
  } finally {
    await client.close();
    await repl.stop();
  }
});
