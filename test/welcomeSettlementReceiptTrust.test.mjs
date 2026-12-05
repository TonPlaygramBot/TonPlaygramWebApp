import test from 'node:test';
import assert from 'node:assert/strict';
import {createWelcomeBonusSettlement,verifiedWelcomeSignupKey,WELCOME_BONUS_ID,BASE_TPG,FRIEND_TPG}
  from '../bot/utils/welcomeBonusSettlement.js';

const id = label => ({_bsontype:'ObjectId',toString:()=>label.repeat(24)});
const signupId=id('a'),inviterId=id('b'),now=Date.parse('2026-12-05T00:30:00Z'),startsAt=now-1000;
const account = (identifier,createdAt)=>({_id:identifier,accountId:String(identifier),telegramId:1,
  walletAddress:'sample',createdAt:new Date(createdAt),balance:0});
const key = (kind,identifier)=>[WELCOME_BONUS_ID,kind,String(identifier)].join(':');
const base = {kind:'base',recipient:signupId,amount:BASE_TPG,reason:'verified_signup',creditedAt:new Date(now)};
const friend = {kind:'friend',recipient:inviterId,amount:FRIEND_TPG,reason:'referred_verified_signup',creditedAt:new Date(now)};
const signup={_id:verifiedWelcomeSignupKey(signupId),provider:'telegram',completedAt:new Date(now-100),inviterId};

const mate = (kind,identifier,receipt) => ({
  transactionId:key(kind,identifier),type:'airdrop',token:'TPG',status:'delivered',
  category:kind==='base'?'welcome_signup':'welcome_referral',detail:WELCOME_BONUS_ID,
  amount:receipt.amount,date:receipt.creditedAt
});
function fixture({baseReceipt,friendReceipt,baseRows=[mate('base',signupId,base)],friendRows=[mate('friend',inviterId,friend)]}) {
  const calls=[];
  const db={collection:name=>({
    findOne:async query=>{
      calls.push([name,String(query._id)]);
      if(name==='users') return String(query._id)===String(signupId) ? account(signupId,now-200) : account(inviterId,now-2000);
      if(name==='welcome_bonus_verified_signups') return signup;
      if(name==='welcome_bonus_receipts_v2') return query._id===key('base',signupId) ? baseReceipt : friendReceipt;
      throw new Error('unexpected read');
    },
    aggregate(pipeline) { return { toArray:async()=>[
      {rows:String(pipeline[0].$match._id)===String(signupId)?baseRows:friendRows}
    ] }; },
    updateOne(){throw new Error('unexpected write');},insertOne(){throw new Error('unexpected write');}
  })};
  const client={startSession:()=>({withTransaction:fn=>fn(),endSession(){}})};
  return {calls, settle:()=>createWelcomeBonusSettlement({db,client,startsAt,cap:Number.MAX_SAFE_INTEGER,clock:()=>now}).settleAccount(signupId)};
}

test('malformed base receipt blocks settlement before reading the inviter or making any write',async()=>{
  for(const bad of [{recipient:inviterId},{creditedAt:new Date(now+1)},{reason:'unexpected'},{amount:-1}]) {
    const f=fixture({baseReceipt:{...base,...bad},friendReceipt:friend});
    assert.deepEqual(await f.settle(),{base:'receipt_review_required',friend:'not_eligible'});
    assert.equal(f.calls.length,3);
  }
});

test('malformed friend receipt blocks a previously unpaid base before any write',async()=>{
  const f=fixture({friendReceipt:{...friend,kind:'base'}});
  assert.deepEqual(await f.settle(),{base:'blocked_by_receipt_review',friend:'receipt_review_required'});
  assert.equal(f.calls.at(-1)[1],key('friend',inviterId));
});

test('both canonical receipts are no-op retries',async()=>{
  const f=fixture({baseReceipt:base,friendReceipt:friend});
  assert.deepEqual(await f.settle(),{base:'already_credited',friend:'already_credited'});
});

test('a missing, duplicated or discrepant wallet mate pauses the complete attempt',async()=>{
  const good = mate('base',signupId,base);
  for (const baseRows of [[],[good,good],[{...good,status:'failed'}],
      [{...good,date:new Date(now+1)}],[{...good,amount:-1}]]) {
    const f=fixture({baseReceipt:base,friendReceipt:friend,baseRows});
    assert.deepEqual(await f.settle(),{base:'receipt_review_required',friend:'not_eligible'});
  }
  const f=fixture({baseReceipt:base,friendReceipt:friend,friendRows:[]});
  assert.deepEqual(await f.settle(),{base:'blocked_by_receipt_review',friend:'receipt_review_required'});
});
