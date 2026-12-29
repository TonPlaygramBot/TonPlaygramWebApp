// Isolated HTTP route fixture, NOT a real database or paid advertisement.
// The integration suite in paidRewardedAds.test.js exercises real MongoDB.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import express from 'express';
import User from '../models/User.js';
import router from '../routes/paidRewardedAds.js';
import {SDK_URL} from '../utils/rewardedAdPolicy.js';
const SECRET='C'.repeat(48),REPORT='D'.repeat(48),BOT='test-only-token';
const env={TPG_PAID_ADS_ENABLED:'true',TPG_PAID_ADS_POLICY_APPROVED:'true',TPG_PAID_ADS_LEDGER_VERIFIED:'true',TPG_PAID_ADS_REWARD:'50',
 MONETAG_REWARDED_ZONE_ID:'1001',MONETAG_REWARDED_SUBZONE_ID:'1002',MONETAG_REWARDED_POSTBACK_SECRET:SECRET,
 MONETAG_REWARDED_SDK_URL:SDK_URL,TPG_PAID_ADS_REPORT_SECRET:REPORT,BOT_TOKEN:BOT};
function signed(id){
 const p=new URLSearchParams({user:JSON.stringify({id}),auth_date:String(Math.floor(Date.now()/1000))});
 const secret=createHmac('sha256','WebAppData').update(BOT).digest();
 const check=[...p].map(([k,v])=>k+'='+v).sort().join('\n');
 p.set('hash',createHmac('sha256',secret).update(check).digest('hex'));return p.toString();
}
test('server-only flow, cap, idempotent credit, report and disabled switch (mock persistence)',async t=>{
 Object.assign(process.env,env);
 const user={_id:'fixture-id',telegramId:111111,isBanned:false,paidAdAttempts:[],transactions:[],minedTPC:0};
 const query=value=>({select(){return this;},lean(){return Promise.resolve(structuredClone(value));}});
 t.mock.method(User,'findOne',filter=>{
  if(filter.telegramId!==undefined)return query(filter.telegramId===user.telegramId?user:null);
  return query(user.paidAdAttempts.some(a=>a.id===filter['paidAdAttempts.id'])?user:null);
 });
 t.mock.method(User,'findOneAndUpdate',(filter,update)=>{
  assert.equal(filter._id,user._id);
  assert.equal(filter.isBanned.$ne,true);
  assert.equal(filter.$expr.$lt[1],3);
  const a=update.$push.paidAdAttempts;assert.equal(filter['paidAdAttempts.requestId'].$ne,a.requestId);
  if(user.paidAdAttempts.some(x=>x.requestId===a.requestId)||user.paidAdAttempts.filter(x=>x.day===a.day).length>=3)return query(null);
  user.paidAdAttempts.push(a);return query(user);
 });
 t.mock.method(User,'updateOne',async(filter,update)=>{
  assert.equal(filter._id,user._id);
  if(update.$pull){assert.ok(update.$pull.paidAdAttempts.createdAt.$lt instanceof Date);return {modifiedCount:0};}
  const match=filter.paidAdAttempts.$elemMatch,receipt=user.paidAdAttempts.find(x=>x.id===match.id&&x.status===match.status);
  assert.equal(match.status,'pending');assert.ok(match.createdAt.$gte instanceof Date);
  assert.equal(filter['transactions.transactionId'].$ne,'paid-ad-'+match.id);
  if(!receipt)return {modifiedCount:0};
  receipt.status=update.$set['paidAdAttempts.$.status'];
  if(update.$inc){
   assert.equal(update.$inc.minedTPC,receipt.reward);
   user.minedTPC+=update.$inc.minedTPC;
   receipt.estimatedUnits=update.$set['paidAdAttempts.$.estimatedUnits'];
   user.transactions.push(update.$push.transactions);
  }
  return {modifiedCount:1};
 });
 t.mock.method(User,'aggregate',async pipeline=>{
  assert.equal(pipeline[1].$unwind,'$paidAdAttempts');
  return ['credited','pending','not_paid'].map(status=>{const entries=user.paidAdAttempts.filter(a=>a.status===status);return {_id:status,count:entries.length,reward:entries.reduce((n,a)=>n+a.reward,0),estimatedUnits:entries.reduce((n,a)=>n+(a.estimatedUnits||0),0)};});
 });
 const server=express().use(express.json()).use('/paid',router).listen(0,'127.0.0.1');
 await once(server,'listening');t.after(()=>{server.close();for(const key of Object.keys(env))delete process.env[key];});
 const base='http://127.0.0.1:'+server.address().port+'/paid';
 async function post(path,body,id){
  const headers={'Content-Type':'application/json'};if(id)headers['x-telegram-init-data']=signed(id);
  const res=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body)});
  return {status:res.status,data:await res.json()};
 }
 const data=()=>({adult:true,consent:true,requestId:randomUUID()});
 async function callback(ymid,override={}){
  return await fetch(base+'/postback?'+new URLSearchParams({secret:SECRET,ymid,zone_id:'1001',sub_zone_id:'1002',request_var:'earn_rewarded',event_type:'impression',reward_event_type:'valued',telegram_id:'111111',estimated_price:'0.0015000',...override}));
 }
 assert.equal((await post('/start',data())).status,401);
 assert.equal((await post('/start',{...data(),consent:false},111111)).status,400);
 const req={...data(),telegramId:222222};
 const retries=await Promise.all([post('/start',req,111111),post('/start',req,111111)]);
 assert.ok(retries.every(r=>r.status===200));assert.equal(retries[0].data.ymid,retries[1].data.ymid);
 const id=retries[0].data.ymid;
 const next=await Promise.all(Array.from({length:5},()=>post('/start',data(),111111)));
 assert.equal(next.filter(r=>r.status===200).length,2);assert.equal(user.paidAdAttempts.length,3);
 assert.equal((await callback(id,{event_type:'click'})).status,200);
 assert.equal((await callback(id,{telegram_id:'222222'})).status,403);
 assert.equal((await callback(id,{secret:'wrong'})).status,403);
 assert.equal(user.minedTPC,0);
 const repeated=await Promise.all(Array.from({length:8},()=>callback(id)));
 assert.ok(repeated.every(r=>r.status===200));assert.equal(user.minedTPC,50);assert.equal(user.transactions.length,1);
 assert.equal(user.transactions[0].transactionId,'paid-ad-'+id);
 assert.equal((await callback(next.find(r=>r.status===200).data.ymid,{reward_event_type:'non_valued',estimated_price:''})).status,200);
 const report=await fetch(base+'/report',{headers:{Authorization:'Bearer '+REPORT}});
 assert.equal(report.status,200);const summary=await report.json();assert.equal(summary.credited,1);assert.equal(summary.rejected,1);assert.equal(summary.pending,1);assert.equal(summary.estimatedUSD,.0015);assert.equal(summary.settled,false);
 assert.equal((await fetch(base+'/report')).status,403);
 process.env.TPG_PAID_ADS_ENABLED='false';assert.equal((await post('/start',data(),111111)).status,503);
 assert.equal((await callback(id)).status,403);
});
