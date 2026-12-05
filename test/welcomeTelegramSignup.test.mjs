import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyWelcomeTelegramSignup,recordWelcomeTelegramSignup} from '../bot/utils/welcomeTelegramSignup.js';
import {DEADLINE} from '../bot/utils/welcomeBonusSettlement.js';
const now = Date.parse('2026-12-05T08:00:00Z');
const startsAt = now - 86400000;
const botToken = 'not-a-real-token-fixture';
const sign = ({id=42,start='welcome_friend_a',auth=now/1000}={})=>{
  const p = new URLSearchParams({user:JSON.stringify({id}),start_param:start,auth_date:String(auth)});
  const secret=createHmac('sha256','WebAppData').update(botToken).digest();
  p.set('hash',createHmac('sha256',secret).update([...p].map(([k,v])=>k+'='+v).sort().join('\n')).digest('hex'));
  return p.toString();
};
const account = {_id:'fresh',accountId:'fresh',walletAddress:'fixture',telegramId:42,createdAt:new Date(now)};
const old = {...account,_id:'older',accountId:'older',telegramId:17,createdAt:new Date(startsAt-100)};
const makeFixture=({inviter=old}={})=>{
  const proofs=new Map();
  const session={inTransaction:()=>true};
  const db={collection:name=>name==='users'?{
    async findOne(filter,opts){assert.equal(filter.referralCode,'friend_a');assert.equal(opts.session,session);return inviter;}
  }:{
    async updateOne(filter,update,opts){
      assert.equal(opts.session,session);assert.equal(opts.upsert,true);
      if(proofs.has(filter._id))return {upsertedCount:0};
      proofs.set(filter._id,update.$setOnInsert);return {upsertedCount:1};
    }
  }};
  const call=(overrides={})=>recordWelcomeTelegramSignup({db,session,account,initData:sign(),botToken,startsAt,now,...overrides});
  return {call,proofs};
};
test('signed Telegram launch supplies one unambiguous campaign code',()=>{
  const ctx={botToken,now}, signed=sign();
  assert.deepEqual(verifyWelcomeTelegramSignup(signed,ctx),{telegramId:42,referralCode:'friend_a'});
  assert.equal(verifyWelcomeTelegramSignup(signed.replace('friend_a','friend_b'),ctx),null);
  assert.equal(verifyWelcomeTelegramSignup(signed+'&start_param=welcome_friend_b',ctx),null);
  assert.equal(verifyWelcomeTelegramSignup(sign({auth:now/1000-3600}),ctx),null);
  assert.deepEqual(verifyWelcomeTelegramSignup(sign({start:'legacy_friend_a'}),ctx),{telegramId:42,referralCode:null});
});
test('same provisioning transaction records one immutable receipt, without a wallet write',async()=>{
  const {call,proofs}=makeFixture();
  assert.equal(await call(),'recorded');
  assert.equal(await call({initData:sign({start:'legacy_friend_a'}),now:now+1000}),'already_recorded');
  assert.deepEqual([...proofs.values()],[{completedAt:new Date(now),inviterId:'older',provider:'telegram'}]);
});
test('mismatch, deadline, no transaction and missing wallet cannot produce a proof',async()=>{
  const {call,proofs}=makeFixture();
  assert.equal(await call({initData:sign({id:43})}),'not_verified');
  assert.equal(await call({now:DEADLINE}),'outside_window');
  assert.equal(await call({account:{...account,walletAddress:''}}),'not_verified');
  await assert.rejects(call({session:{inTransaction:()=>false}}),/requires_provision_transaction/);
  assert.equal(proofs.size,0);
});
test('self, incomplete or newer accounts never become inviters',async()=>{
  for(const inviter of [account,{...old,walletAddress:''},{...old,createdAt:new Date(now+1)},null]){
    const {call,proofs}=makeFixture({inviter});
    assert.equal(await call(),'recorded');assert.equal([...proofs.values()][0].inviterId,null);
  }
});
