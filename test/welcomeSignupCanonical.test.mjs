import test from 'node:test';
import assert from 'node:assert/strict';
import { createWelcomeBonusSettlement, isCanonicalWelcomeSignup, verifiedWelcomeSignupKey } from '../bot/utils/welcomeBonusSettlement.js';

const objectId = hex => ({ _bsontype:'ObjectId', toString:()=>hex });
const id=objectId('a'.repeat(24)), startsAt=Date.parse('2026-12-05T00:00:00Z');
const account={_id:id,telegramId:12,createdAt:new Date(startsAt+10),accountId:'new',walletAddress:'synthetic',balance:0};
const proof={_id:verifiedWelcomeSignupKey(id),provider:'telegram',completedAt:new Date(startsAt+20),inviterId:null};

test('recognizes the current Telegram producer shape; rejects mismatched provider, account or timestamp',()=>{
  assert.equal(isCanonicalWelcomeSignup(account,proof),true);
  assert.equal(isCanonicalWelcomeSignup({...account,telegramId:undefined,googleId:'synthetic'},
    {...proof,provider:'google'}),true);
  for(const change of [{provider:'unknown'},{provider:'google'},{_id:'other'},
      {completedAt:new Date(startsAt+9)},{inviterId:'b'.repeat(24)}]) {
    assert.equal(isCanonicalWelcomeSignup(account,{...proof,...change}),false);
  }
});

test('settlement returns review before reading receipts or writing anything for malformed proof',async()=>{
  const operations=[];
  const db={collection:name=>({findOne:async()=>{operations.push(name);
      if(name==='users')return account;
      if(name==='welcome_bonus_verified_signups')return {...proof,provider:'invalid'};
      throw new Error('unexpected_read');
    },updateOne(){throw new Error('unexpected_write');},insertOne(){throw new Error('unexpected_write');}})};
  const client={startSession:()=>({withTransaction:fn=>fn(),endSession(){}})};
  const api=createWelcomeBonusSettlement({client,db,startsAt,cap:Number.MAX_SAFE_INTEGER,clock:()=>startsAt+30});
  assert.deepEqual(await api.settleAccount(id),{base:'proof_review_required',friend:'not_eligible'});
  assert.deepEqual(operations,['users','welcome_bonus_verified_signups']);
});
