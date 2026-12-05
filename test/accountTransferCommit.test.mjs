import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { commitAccountTransfer } from '../bot/utils/accountTransferCommit.js';
import { pendingAccountTransfer, clearAccountTransfer } from '../webapp/src/utils/accountTransferPending.mjs';

function fixture() {
  let rows = new Map([['S',{_id:'S',accountId:'S',balance:300,transactions:[],other:['keep']}],
    ['R',{_id:'R',accountId:'R',balance:10,telegramId:7,transactions:[]}],
    ['POOL',{_id:'POOL',accountId:'POOL',balance:0,transactions:[]}]]);
  let tx;
  const session = {async withTransaction(run){tx=structuredClone(rows); await run(); rows=tx;}, async endSession(){}};
  class User {
    static async startSession(){return session;}
    static findOne({accountId}){return {session:s=>{
      assert.equal(s,session);return {lean:async()=>structuredClone(tx.get(accountId))};
    }};}
    static async updateOne({_id},u,{session:s}){
      assert.equal(s,session);
      const row=tx.get(_id);row.balance+=u.$inc.balance;row.transactions.push(...u.$push.transactions.$each);
      return {modifiedCount:1};
    }
  }
  const make = extra => commitAccountTransfer({User,fromAccount:'S',toAccount:'R',amount:100,safeNote:'note',
    feeTargets:{receiver:'POOL',sender:'POOL'},ownsSender:row=>row.accountId==='S',
    requestId:'fbbbbbbb-1234-4abc-ab12-123456789012',...extra});
  return {make, read:id=>rows.get(id)};
}

test('same request restores one receipt, changes neither party nor fee pool again',async()=>{
  const f=fixture();
  const first=await f.make();
  const retry=await f.make();
  assert.equal(first.balance,198);
  assert.equal(first.receiverTelegramId,7);
  assert.equal(first.replay,false);
  assert.equal(retry.replay,true);
  assert.equal(retry.transaction.transactionId,first.transaction.transactionId);
  assert.equal(f.read('S').transactions.length,1);
  assert.equal(f.read('R').transactions.length,1);
  assert.equal(f.read('R').balance,109);
  assert.equal(f.read('POOL').transactions.length,2);
  assert.equal(f.read('POOL').balance,3);
  assert.deepEqual(f.read('S').other,['keep']);
});

test('a request is bound to original amount, recipient and note, after fresh authorization',async()=>{
  const f=fixture();await f.make();
  for (const extra of [{amount:101},{toAccount:'OTHER'},{safeNote:'changed'}]) {
    assert.equal((await f.make(extra)).error,'transfer_request_mismatch');
  }
  assert.equal((await f.make({ownsSender:()=>false})).error,'forbidden');
  assert.equal(f.read('S').transactions.length,1);
});

test('browser remembers the exact request after an uncertain response until confirmation',async()=>{
  const values=new Map();
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const payload={fromAccount:'S',toAccount:'R',amount:100,note:'secret'};
  const first=await pendingAccountTransfer(storage,webcrypto,payload);
  assert.deepEqual(await pendingAccountTransfer(storage,webcrypto,payload),first);
  assert.notEqual((await pendingAccountTransfer(storage,webcrypto,{...payload,amount:101})).requestId,first.requestId);
  assert.equal(JSON.stringify([...values]).includes('secret'),false);
  clearAccountTransfer(storage,first);
  assert.notEqual((await pendingAccountTransfer(storage,webcrypto,payload)).requestId,first.requestId);
});
