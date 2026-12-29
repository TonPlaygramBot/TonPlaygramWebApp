import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import express from 'express';
import mongoose from 'mongoose';
import {MongoMemoryServer} from 'mongodb-memory-server';
import User from '../models/User.js';
import router from '../routes/paidRewardedAds.js';
import {claimRewards,updateMiningRewards,MINING_SESSION_MS} from '../utils/miningUtils.js';
import {resolveAccountBalance} from '../utils/userUtils.js';
import {SDK_URL,paidAdConfig,parsePaidPostback,secretMatches,estimateUnits,dayKey} from '../utils/rewardedAdPolicy.js';

const SECRET='A'.repeat(48),REPORT='B'.repeat(48),BOT='isolated-test-token';
const env={TPG_PAID_ADS_ENABLED:'true',TPG_PAID_ADS_POLICY_APPROVED:'true',TPG_PAID_ADS_LEDGER_VERIFIED:'true',TPG_PAID_ADS_SDK_REVIEWED:'true',TPG_PAID_ADS_REWARD:'50',
 MONETAG_REWARDED_ZONE_ID:'1001',MONETAG_REWARDED_SUBZONE_ID:'1001',MONETAG_REWARDED_POSTBACK_SECRET:SECRET,
 MONETAG_REWARDED_SDK_URL:SDK_URL,TPG_PAID_ADS_REPORT_SECRET:REPORT,BOT_TOKEN:BOT};
function signed(id){
 const p=new URLSearchParams({user:JSON.stringify({id}),auth_date:String(Math.floor(Date.now()/1000))});
 const secret=createHmac('sha256','WebAppData').update(BOT).digest();
 const check=[...p].map(([k,v])=>k+'='+v).sort().join('\n');
 p.set('hash',createHmac('sha256',secret).update(check).digest('hex'));
 return p.toString();
}
function event(id,overrides={}){
 return {secret:SECRET,ymid:id,zone_id:'1001',sub_zone_id:'1001',request_var:'earn_rewarded',
    event_type:'impression',reward_event_type:'valued',telegram_id:'111111',estimated_price:'0.0015000',...overrides};
}
test('paid configuration fails closed and provider event validation is strict',()=>{
 assert.equal(paidAdConfig({}).enabled,false);
 const cfg=paidAdConfig(env);assert.equal(cfg.enabled,true);
 for(const [key,v] of Object.entries({TPG_PAID_ADS_ENABLED:'false',TPG_PAID_ADS_POLICY_APPROVED:'false',TPG_PAID_ADS_LEDGER_VERIFIED:'false',TPG_PAID_ADS_SDK_REVIEWED:'false',TPG_PAID_ADS_REWARD:'51',MONETAG_REWARDED_ZONE_ID:'bad',MONETAG_REWARDED_SUBZONE_ID:'',MONETAG_REWARDED_POSTBACK_SECRET:'short',MONETAG_REWARDED_SDK_URL:'https://unknown.example/script.js'}))
  assert.equal(paidAdConfig({...env,[key]:v}).enabled,false);
 assert.equal(secretMatches('é'.repeat(48),SECRET),false);
 assert.equal(estimateUnits('0.0015000'),15000);
 for(const x of ['0','-1','1e2','NaN','10.0000001','0.00000001'])assert.equal(estimateUnits(x),null);
 const id='a'.repeat(32);assert.equal(parsePaidPostback(event(id),cfg).estimatedUnits,15000);
 assert.equal(parsePaidPostback(event(id,{secret:'wrong'}),cfg).status,403);
 assert.equal(parsePaidPostback(event(id,{zone_id:'other'}),cfg).status,400);
 assert.equal(parsePaidPostback(event(id,{request_var:'other'}),cfg).status,400);
 assert.equal(parsePaidPostback(event(id,{event_type:'click'}),cfg).ignore,true);
 assert.equal(parsePaidPostback(event(id,{reward_event_type:'non_valued',estimated_price:''}),cfg).valued,false);
});

test('real Mongo verified receipt, pending TPG and atomic claim survive concurrent events',async t=>{
 const db=await MongoMemoryServer.create();
 await mongoose.connect(db.getUri());await User.init();
 Object.assign(process.env,env);
 const u=await User.create({telegramId:111111,referralCode:'test111111'});
 const v=await User.create({telegramId:222222,referralCode:'test222222'});
 const server=express().use(express.json()).use('/paid',router).listen(0,'127.0.0.1');
 await once(server,'listening');
 t.after(async()=>{server.close();await mongoose.disconnect();await db.stop();for(const key of Object.keys(env))delete process.env[key];});
 const base='http://127.0.0.1:'+server.address().port+'/paid';
 const body=()=>({requestId:randomUUID(),adult:true,consent:true});
 async function post(path,data,id){
   const headers={'Content-Type':'application/json'};if(id)headers['x-telegram-init-data']=signed(id);
   const r=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(data)});
   return {status:r.status,body:await r.json()};
 }
 const callback=(id,overrides)=>fetch(base+'/postback?'+new URLSearchParams(event(id,overrides)));
 const read=()=>User.findById(u._id).select('+paidAdAttempts').lean();
 assert.equal((await post('/start',body())).status,401);
 assert.equal((await post('/start',{...body(),adult:false},111111)).status,400);
 assert.equal((await post('/status',{},111111)).body.attempts,0);
 // An untrusted body identity cannot change the owning signed Telegram user.
 const req={...body(),telegramId:222222};
 const retries=await Promise.all([post('/start',req,111111),post('/start',req,111111)]);
 assert.ok(retries.every(x=>x.status===200),JSON.stringify(retries));assert.equal(retries[0].body.ymid,retries[1].body.ymid);
 const ad1=retries[0].body.ymid;
 assert.equal((await read()).paidAdAttempts.length,1);
 assert.equal((await User.findById(v._id).select('+paidAdAttempts').lean()).paidAdAttempts,undefined);
 const concurrent=await Promise.all(Array.from({length:5},()=>post('/start',body(),111111)));
 const valid=concurrent.filter(x=>x.status===200);
 assert.equal(valid.length,2,JSON.stringify(concurrent));assert.ok(concurrent.filter(x=>x.status!==200).every(x=>x.status===409));
 const ad2=valid[0].body.ymid,ad3=valid[1].body.ymid;
 assert.equal((await read()).paidAdAttempts.length,3);
 assert.equal((await callback(ad1,{secret:'bad'})).status,403);
 assert.equal((await callback(ad1,{zone_id:'1003'})).status,400);
 assert.equal((await callback(ad1,{telegram_id:'222222'})).status,403);
 assert.equal((await callback(ad1,{event_type:'click'})).status,200);
 assert.equal((await read()).minedTPC,0);
 const paid=await Promise.all(Array.from({length:8},()=>callback(ad1)));
 assert.ok(paid.every(x=>x.status===200));
 let state=await read();assert.equal(state.minedTPC,50);assert.equal(state.balance,0);assert.equal(state.transactions.length,0);assert.equal(resolveAccountBalance(state),0,'pending ad must not become spendable');
 assert.equal(state.paidAdAttempts.find(x=>x.id===ad1).estimatedUnits,15000);
 assert.equal((await callback(ad2,{reward_event_type:'non_valued',estimated_price:''})).status,200);
 assert.equal((await callback(ad2)).status,200);
 assert.equal((await callback(ad3,{telegram_id:''})).status,200);
 state=await read();assert.equal(state.minedTPC,100);assert.equal(state.transactions.length,0);
 assert.equal(state.paidAdAttempts.filter(a=>a.status==='credited').length,2);
 const report=await fetch(base+'/report?day='+dayKey(),{headers:{Authorization:'Bearer '+REPORT}});
 assert.equal(report.status,200);const data=await report.json();assert.equal(data.credited,2);assert.equal(data.rejected,1);assert.equal(data.tpgCredited,100);assert.equal(data.estimatedUSD,.003);assert.equal(data.settled,false);
 assert.equal((await fetch(base+'/report')).status,403);
 // Two stale mining documents settle the same expired session only once;
 // the previously verified ad credits survive both.
 await User.updateOne({_id:u._id},{$set:{isMining:true,lastMineAt:new Date(Date.now()-MINING_SESSION_MS-1000)}});
 const expiryDocs=await Promise.all([User.findById(u._id),User.findById(u._id)]);
 await Promise.all(expiryDocs.map(updateMiningRewards));
 state=await read();assert.equal(state.minedTPC,100);assert.equal(state.balance,1000);
 assert.equal(state.transactions.filter(x=>x.type==='mining').length,1);
 // A late provider callback from a previous day's synthetic reservation
 // competes with two claims. No real provider or traffic is involved.
 const late='e'.repeat(32), priorDate=new Date(Date.now()-24*60*60_000);
 await User.updateOne({_id:u._id},{$push:{paidAdAttempts:{id:late,requestId:randomUUID(),day:dayKey(priorDate),createdAt:priorDate,zone:'1001',subZone:'1001',reward:50,status:'pending',adultConfirmed:true,consentVersion:'test'}}});
 const docs=await Promise.all([User.findById(u._id),User.findById(u._id)]);
 const [a,b,lateResponse]=await Promise.all([claimRewards(docs[0]),claimRewards(docs[1]),callback(late)]);
 assert.equal(lateResponse.status,200);
 state=await read();assert.equal(a+b+state.minedTPC,150);
 assert.equal(state.balance,1000+a+b);
 const final=await claimRewards(await User.findById(u._id));
 state=await read();assert.equal(a+b+final,150);assert.equal(state.minedTPC,0);assert.equal(state.balance,1150);
 assert.equal(state.transactions.filter(x=>x.type==='claim').reduce((n,x)=>n+x.amount,0),150);
 process.env.TPG_PAID_ADS_ENABLED='false';
 assert.equal((await post('/status',{},111111)).body.enabled,false);
 assert.equal((await post('/start',body(),111111)).status,503);
 assert.equal((await callback(ad1)).status,403);
});
