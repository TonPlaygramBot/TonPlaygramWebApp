import test from 'node:test';
import assert from 'node:assert/strict';
import {accountBalanceRepairFilter,resolveAccountReadSnapshot} from '../bot/utils/accountBalanceRepair.js';

const row={_id:'test',accountId:'account',telegramId:42,balance:20,transactions:[{amount:31}]};
const calc=user=>Math.max(user.balance,user.transactions.reduce((total,x)=>total+x.amount,0));
test('repair increments only a stale low balance with matching identity and DB-side ledger sum',async()=>{
 let writes=0;
 const result=await resolveAccountReadSnapshot({initial:{...row},resolveBalance:calc,canRead:()=>true,
  reload:async()=>assert.fail('no reload after successful repair'),
  atomicRepair:async(user,value,target)=>{
   writes++;
   const filter=accountBalanceRepairFilter(user,value,target);
   assert.deepEqual({id:filter._id,account:filter.accountId,telegram:filter.telegramId,balance:filter.balance},
    {id:'test',account:'account',telegram:42,balance:20});
   assert.deepEqual(filter.$expr.$cond[0],{$isArray:'$transactions'});
   assert.equal(filter.$expr.$cond[1].$eq[1],31);
   return {modifiedCount:1};
  }});
 assert.equal(result.balance,31);assert.equal(writes,1);assert.equal(result.user.balance,20);
});
test('when a concurrent debit changes ledger only, retry reads the fresh wallet without an overwrite',async()=>{
 let writes=0;
 const result=await resolveAccountReadSnapshot({initial:{...row},resolveBalance:calc,canRead:()=>true,
  atomicRepair:async()=>{writes++;return {modifiedCount:0};},
  reload:async()=>({...row,transactions:[...row.transactions,{amount:-11}]})});
 assert.equal(result.balance,20);assert.equal(writes,1);assert.equal(result.user.transactions.length,2);
});
test('when a concurrent credit raises persisted balance, the response reflects fresh spendable balance',async()=>{
 let writes=0;
 const result=await resolveAccountReadSnapshot({initial:{...row},resolveBalance:calc,canRead:()=>true,
  atomicRepair:async()=>{writes++;return {modifiedCount:0};},
  reload:async()=>({...row,balance:52,transactions:[...row.transactions,{amount:21}]})});
 assert.equal(result.balance,52);assert.equal(writes,1);
});
test('legacy array normalization remains display-only; access is reconsidered after a CAS miss',async()=>{
 const display=await resolveAccountReadSnapshot({initial:{...row,transactions:'[]'},canRead:()=>true,
  resolveBalance:user=>{user.transactions=[{amount:40}];return 40;},
  atomicRepair:async()=>assert.fail('legacy ledger must not authorize a repair')});
 assert.equal(display.balance,40);
 const denied=await resolveAccountReadSnapshot({initial:{...row},resolveBalance:calc,canRead:user=>user.telegramId===42,
  atomicRepair:async()=>({modifiedCount:0}),reload:async()=>({...row,telegramId:100})});
 assert.equal(denied,null);
});
