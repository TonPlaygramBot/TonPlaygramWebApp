import test from 'node:test';
import assert from 'node:assert/strict';
import {buildStorefrontWalletUpdate,commitExistingStorefront} from '../bot/utils/storefrontWalletCommit.js';
const fixture={_id:'f',accountId:'f',telegramId:28,balance:10,transactions:[{amount:30}],
 poolRoyalInventory:{cue:['old']},snookerRoyalInventory:{},airHockeyInventory:{}};
const item={slug:'poolroyale',type:'cue',optionId:'test',price:6}, clock=()=>new Date('2026-12-05T10:00:00Z');
const deliver=(staged,items)=>{
 staged.poolRoyalInventory={cue:[...staged.poolRoyalInventory.cue,item.optionId]};
 return {pool:items,snooker:[],unsupported:[],airHockey:[]};
};
const base={mode:'account-legacy',load:async()=>fixture,canAccess:()=>true,deliver,items:[item],totalPrice:item.price,clock};
test('legacy Account checkout uses persisted spendable balance and preserves full receipt response',async()=>{
 const result=await commitExistingStorefront({...base,commit:async change=>{
  assert.equal(change.next,4);
  const {filter,update}=buildStorefrontWalletUpdate(change);
  assert.equal(filter.balance,10);assert.equal(update.$set.balance,4);
  assert.equal(update.$push.transactions.detail,'Store purchase');
  return {transactions:[{...update.$push.transactions,receiptFixture:'committed'}]};
 }});
 assert.equal(result.status,200);
 assert.equal(result.telegramId,28);
 assert.deepEqual(result.body.delivery,{pool:1,snooker:0,unsupported:0});
 assert.equal(result.body.balance,4);
 assert.equal(result.body.transaction.receiptFixture,'committed');
 assert.equal(result.body.transaction.detail,'Store purchase');
});
test('legacy cannot spend unpersisted ledger reconciliation and does not notify on a rejected commit',async()=>{
 const insufficient=await commitExistingStorefront({...base,totalPrice:20,commit:()=>assert.fail('no debit')});
 assert.equal(insufficient.body.error,'insufficient balance');
 assert.equal(insufficient.telegramId,undefined);
 const revoked=await commitExistingStorefront({...base,
  canAccess:user=>user.telegramId===28,load:(()=>{let n=0;return async()=>++n===1?fixture:{...fixture,telegramId:37};})(),
  commit:async()=>false});
 assert.equal(revoked.status,403);
 assert.equal(revoked.telegramId,undefined);
});
