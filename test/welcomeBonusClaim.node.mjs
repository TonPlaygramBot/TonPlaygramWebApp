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
    const signed=(id, start) => {
      const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)), user:JSON.stringify({id})});
      if(start)params.set('start_param',start);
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
      {accountId:'owner-fixture',referralCode:'101',telegramId:101,balance:13,transactions:[{amount:13}],isBanned:false},
      {accountId:'friend-fixture',referralCode:'202',telegramId:202,balance:0,transactions:[],isBanned:false},
      {accountId:'extra-fixture',referralCode:'303',telegramId:303,balance:0,transactions:[],isBanned:false},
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
    await t.test('signed invite from Earn reaches first Telegram registration, exactly one join and one inviter reward',async()=>{
      const {default:User}=await import('../bot/models/User.js');
      const {welcomeTelegramConfig,saveWelcomeTelegramAccount}=await import('../bot/services/welcomeTelegramEnrollment.js');
      await User.init();
      process.env.WELCOME_BONUS_CAMPAIGN_ID='welcome-provision-qa';
      process.env.WELCOME_BONUS_TELEGRAM_SIGNUP_ENABLED='true';
      process.env.WELCOME_BONUS_TELEGRAM_BOT='FixtureWelcomeBot';
      process.env.WELCOME_TELEGRAM_INVITE_KEY=Buffer.alloc(32,9).toString('base64url');
      const campaignId=process.env.WELCOME_BONUS_CAMPAIGN_ID;
      await db.collection('welcome_bonus_campaigns').insertOne({...campaign,_id:campaignId,cap:100,credited:0});
      const approvedHistoricalOwner={...member('owner-fixture',new Date(now-2*day)),campaignId,
        _id:createHash('sha256').update(JSON.stringify([campaignId,'owner-fixture'])).digest('hex')};
      await proofs.insertOne(approvedHistoricalOwner);
      assert.deepEqual(await request(owner),{http:200,data:{credited:7,status:'claimed'}});
      const earnInvite=async(headers)=>fetch(endpoint.replace(/claim$/,'invite'),{method:'POST',headers:{'content-type':'application/json',...headers},body:'{}'});
      assert.equal((await earnInvite({'x-telegram-id':'101'})).status,401);
      const invite=await earnInvite(owner);assert.equal(invite.status,200);
      const {link}=await invite.json();
      const start=new URL(link).searchParams.get('startapp');
      assert.match(start,/^welcome_w2_[A-Za-z0-9_-]{32}$/);
      assert.equal((await (await earnInvite(owner)).json()).link,link);
      const reserved=signed(404,start), latest=()=>new Date();
      const create=(input,accountId='new-404')=>saveWelcomeTelegramAccount({db,connection:User.db,
        config:welcomeTelegramConfig(),telegramId:404,initData:input,now:latest(),
        makeUser:()=>new User({accountId,telegramId:404,referralCode:'404'})});
      // Altering a signed deep link does not create a User or eligibility.
      const tampered=new URLSearchParams(reserved);tampered.set('start_param',start.replace(/.$/,'!'));
      await assert.rejects(create(tampered.toString()),/not_verified/);
      assert.equal(await users.countDocuments({telegramId:404}),0);
      assert.deepEqual(await request(owner),{http:200,data:{credited:0,status:'up_to_date'}});
      const result=await create(reserved);assert.equal(result.accountId,'new-404');assert.equal(result.$session(),null);
      assert.equal(await proofs.countDocuments({campaignId,accountId:'new-404',signedJoin:true,attributedInviterAccountId:'owner-fixture'}),1);
      await assert.rejects(create(reserved,'different-account'),{code:11000});
      assert.deepEqual(await request(owner),{http:200,data:{credited:11,status:'claimed'}});
      assert.deepEqual(await request(owner),{http:200,data:{credited:0,status:'up_to_date'}});
      assert.deepEqual(await request({'x-telegram-init-data':reserved}),{http:200,data:{credited:7,status:'claimed'}});
      assert.equal(await receipts.countDocuments({campaignId,accountId:'owner-fixture'}),2);
      assert.deepEqual((await users.findOne({telegramId:101})).transactions.filter(x=>x.category==='welcome_bonus').map(x=>x.amount),[7,11,7,11]);
      assert.equal(await db.collection('welcome_bonus_telegram_first_joins').countDocuments({campaignId}),1);
      // Simulated deletion never resets the Telegram identity's campaign receipt.
      await users.deleteOne({telegramId:404});
      await create(reserved,'recreated-404');
      assert.equal(await proofs.countDocuments({campaignId,accountId:'recreated-404'}),0);
      assert.equal((await request({'x-telegram-init-data':reserved})).http,409);
    });
  } finally {
    delete process.env.WELCOME_BONUS_CLAIMS_ENABLED;
    delete process.env.WELCOME_BONUS_TELEGRAM_SIGNUP_ENABLED;
    delete process.env.WELCOME_BONUS_TELEGRAM_BOT;
    delete process.env.WELCOME_TELEGRAM_INVITE_KEY;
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
