import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {access} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {once} from 'node:events';

const repoRequire=createRequire(new URL('../bot/package.json',import.meta.url));

test('signed Welcome Bonus claim uses one wallet credit per verified milestone in disposable Mongo', {timeout:120_000}, async t => {
  const fixture = process.env.TPG_WELCOME_TEST_MONGOD;
  const replicaPackage = process.env.TPG_WELCOME_TEST_MONGO_MEMORY;
  assert.ok(fixture && isAbsolute(fixture) && replicaPackage && isAbsolute(replicaPackage),
    'Set explicit local-only MongoDB fixture paths; no production URI is accepted');
  await access(fixture);
  process.env.MONGOMS_RUNTIME_DOWNLOAD='false';
  process.env.MONGOMS_SYSTEM_BINARY=fixture;
  process.env.MONGOMS_VERSION='7.0.14';
  process.env.BOT_TOKEN='fixture-telegram-verifier-only';
  process.env.WELCOME_BONUS_CAMPAIGN_ID='welcome-qa';
  delete process.env.WELCOME_BONUS_CLAIMS_ENABLED;
  const {MongoMemoryReplSet}=createRequire(replicaPackage)('mongodb-memory-server');
  const repl = await MongoMemoryReplSet.create({
    binary:{version:'7.0.14', systemBinary:fixture},
    instanceOpts:[{args:["--nounixsocket"]}],
    replSet:{count:1,ip:'127.0.0.1',storageEngine:'wiredTiger'}
  });
  const express=repoRequire('express');
  const mongoose=repoRequire('mongoose');
  let server;
  try {
    const uri=repl.getUri(), address=new URL(uri);
    assert.equal(address.hostname,'127.0.0.1');
    await mongoose.connect(uri,{dbName:'welcome_bonus_isolated_qa',serverSelectionTimeoutMS:10_000});
    const db=mongoose.connection.db;
    const app=express();
    app.use(express.json());
    app.use('/api/welcome-bonus',(await import('../bot/routes/welcomeBonus.js')).default);
    server=app.listen(0,'127.0.0.1');
    await once(server,'listening');
    const endpoint=`http://127.0.0.1:${server.address().port}/api/welcome-bonus/claim`;
    const signed=(id) => {
      const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)), user:JSON.stringify({id})});
      const message=[...params].map(([key,value])=>`${key}=${value}`).sort().join('\n');
      const secret=createHmac('sha256','WebAppData').update(process.env.BOT_TOKEN).digest();
      params.set('hash',createHmac('sha256',secret).update(message).digest('hex'));
      return params.toString();
    };
    const request = async (headers={},body={}) => {
      const result=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
      return {http:result.status,data:await result.json()};
    };
    const owner={'x-telegram-init-data':signed(101)};
    const now=Date.now(), day=86_400_000;
    const campaign={_id:'welcome-qa',state:'open',termsApproved:true,
      startsAt:new Date(now-day), endsAt:new Date(now+day),claimEndsAt:new Date(now+2*day),
      cap:25,credited:0,joinAmount:7,inviteAmount:11,includeExisting:true};
    const users=db.collection('users'), proofs=db.collection('welcome_bonus_eligibility');
    const receipts=db.collection('welcome_bonus_receipts');
    const key = id=>createHash('sha256').update(JSON.stringify([campaign._id,id])).digest('hex');
    const member=(accountId,joinedAt,other={})=>({_id:key(accountId),campaignId:campaign._id,accountId,
      signedJoin:true,joinedAt,ledgerResolved:true,joinPreviouslyCredited:false,invitePreviouslyCredited:false,...other});
    await users.insertMany([
      {accountId:'owner-fixture',telegramId:101,balance:13,transactions:[{amount:13}],isBanned:false},
      {accountId:'friend-fixture',telegramId:202,balance:0,transactions:[],isBanned:false},
      {accountId:'extra-fixture',telegramId:303,balance:0,transactions:[],isBanned:false},
    ]);
    await db.collection('welcome_bonus_campaigns').insertOne(campaign);
    await proofs.insertMany([
      member('owner-fixture',new Date(now-2*day),{qualifyingFriendAccountId:'friend-fixture'}),
      member('friend-fixture',new Date(now-2000),{signedJoin:false,verifiedAttribution:true,attributedInviterAccountId:'owner-fixture'}),
      member('extra-fixture',new Date(now-1500))
    ]);
    await t.test('disabled by default; unsigned hints and request body never select the credited account',async()=>{
      assert.equal((await request(owner)).http,404);
      process.env.WELCOME_BONUS_CLAIMS_ENABLED='true';
      assert.equal((await request({'x-telegram-id':'101'})).http,401);
      assert.equal((await request(owner,{accountId:'friend-fixture',amount:777})).http,400);
      assert.equal(await receipts.countDocuments(),0);
    });
    await t.test('parallel signed claim on an existing account pays base once, no invite credit before verified join',async()=>{
      const parallel=await Promise.all(Array.from({length:10},()=>request(owner)));
      assert.ok(parallel.every(r=>r.http===200), JSON.stringify(parallel));
      assert.equal(parallel.reduce((sum,row)=>sum+row.data.credited,0),7);
      assert.equal((await users.findOne({telegramId:101})).balance,20);
      assert.equal((await users.findOne({telegramId:202})).balance,0);
      assert.equal(await receipts.countDocuments(),1);
    });
    await t.test('first verified friend earns one additional inviter credit; budget and wallet move together',async()=>{
      await proofs.updateOne({_id:key('friend-fixture')},{$set:{signedJoin:true}});
      assert.deepEqual(await request(owner),{http:200,data:{credited:11,status:'claimed'}});
      assert.deepEqual(await request(owner),{http:200,data:{credited:0,status:'up_to_date'}});
      assert.deepEqual(await request({'x-telegram-init-data':signed(202)}),{http:200,data:{credited:7,status:'claimed'}});
      assert.equal((await request({'x-telegram-init-data':signed(303)})).http,409);
      assert.equal((await users.findOne({telegramId:303})).balance,0);
      const ownerRow=await users.findOne({telegramId:101});
      assert.equal(ownerRow.balance,31);
      assert.deepEqual(ownerRow.transactions.slice(1).map(x=>[x.type,x.category,x.amount]),
        [['airdrop','welcome_bonus',7],['airdrop','welcome_bonus',11]]);
      assert.equal((await db.collection('welcome_bonus_campaigns').findOne({_id:campaign._id})).credited,25);
      assert.equal(await receipts.countDocuments(),3);
    });
  } finally {
    delete process.env.WELCOME_BONUS_CLAIMS_ENABLED;
    server?.closeAllConnections();
    if (server) await new Promise(resolve=>server.close(resolve));
    await mongoose.disconnect();
    await repl.stop();
  }
});

test('public Welcome Bonus status publishes only approved terms when the campaign is open',async()=>{
  const {readWelcomeBonusStatus}=await import('../bot/services/welcomeBonus.js');
  const now=new Date('2026-12-07T09:00:00.000Z');
  const campaign={
    _id:'qa',state:'open',termsApproved:true,joinAmount:5000,inviteAmount:7500,
    cap:50000,credited:0,includeExisting:true,
    startsAt:new Date('2026-12-07T08:00:00.000Z'),
    endsAt:new Date('2026-12-22T00:00:00.000Z'),
    claimEndsAt:new Date('2026-12-29T00:00:00.000Z'),
    arbitraryPrivate:'never disclosed'
  };
  const db={collection:()=>({findOne:async()=>campaign})};
  const terms=await readWelcomeBonusStatus({db,campaignId:'qa',now});
  assert.deepEqual(terms,{state:'open',joinAmount:5000,inviteAmount:7500,includeExisting:true,
    endsAt:campaign.endsAt.toISOString(),claimEndsAt:campaign.claimEndsAt.toISOString()});
  campaign.credited=49000;
  assert.deepEqual(await readWelcomeBonusStatus({db,campaignId:'qa',now}),{state:'closed'});
  assert.deepEqual(await readWelcomeBonusStatus({db,campaignId:null,now}),{state:'closed'});
});
