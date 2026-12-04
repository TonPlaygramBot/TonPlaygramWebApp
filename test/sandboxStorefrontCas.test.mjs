import test from 'node:test';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {purchaseSandboxStorefront as purchase} from '../bot/utils/sandboxStorefrontCas.js';

const key=({slug,type,optionId})=>[slug,type,optionId].join(':');
const A='fixture-A', B='fixture-B';
const item=(slug,type,optionId,price)=>({slug,type,optionId,price});
const sky=item('poolroyale','cue','sky',7);
const frost=item('snookerroyale','cue','frost',8);
const fields={poolroyale:'poolRoyalInventory',snookerroyale:'snookerRoyalInventory',airhockey:'airHockeyInventory'};
const REQUEST = n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture({balance=20,beforeWrite,permit=true}={}){
 const catalog=new Map([sky,frost].map(entry=>[key(entry),entry]));
 const users=new Map([A,B].map(accountId=>[accountId,{_id:'id-'+accountId,accountId,balance,transactions:[]}]));
 const ops=[];
 let reads=0;
 const clone=structuredClone;
 const env={NODE_ENV:'test',STOREFRONT_CAS_SANDBOX_ENABLED:'true'};
 const User={
  db:{readyState:1,host:'127.0.0.1',name:'test_storefront_cas_local'},
  findOne:({accountId})=>({lean:async()=>{
   reads++;
   return clone(users.get(accountId));
  }}),
  findOneAndUpdate:(criteria,update,options)=>({lean:async()=>{
   ops.push({criteria:clone(criteria),update:clone(update),options});
   const document=users.get(criteria.accountId);
   await beforeWrite?.(document,ops.length);
   if(!permit||document._id!==criteria._id||document.isBanned||
      document.balance!==criteria.balance.$eq||document.balance<criteria.balance.$gte||
      document.transactions.some(row=>row.transactionId===criteria['transactions.transactionId'].$ne)||
      Object.values(fields).some(field=>Object.hasOwn(document,field)!==criteria[field].$exists||
        (criteria[field].$exists&&!isDeepStrictEqual(document[field],criteria[field].$eq))))return null;
   document.balance+=update.$inc.balance;
   Object.assign(document,clone(update.$set));
   document.transactions.push(clone(update.$push.transactions));
   return clone(document);
  }})
 };
 const deliver=(working,lines)=>{
  const result={pool:[],snooker:[],airHockey:[],unsupported:[]};
  const names={poolroyale:'pool',snookerroyale:'snooker',airhockey:'airHockey'};
  for(const field of Object.values(fields))working[field]??={};
  for(const line of lines){
   const available=working[fields[line.slug]][line.type]??=[];
   if(available.includes(line.optionId))continue;
   working[fields[line.slug]][line.type]=[...available,line.optionId];
   result[names[line.slug]].push(line);
  }
  return result;
 };
 const run=(n,entry=sky,overrides={})=>purchase({User,env,catalog,deliver,
  resolvedAccountId:A,requestId:REQUEST(n),items:[entry],expectedTPG:entry.price,...overrides});
 return {run,users,ops,env,User,catalog,reads:()=>reads};
}

test('fails closed outside non-production disposable DB before touching any account',async()=>{
 const f=fixture();
 f.env.NODE_ENV='production';
 assert.equal((await f.run(1)).status,503);
 f.env.NODE_ENV='test'; f.User.db.name='shared';
 assert.equal((await f.run(1)).status,503);
 f.User.db.name='test_storefront_cas_local'; f.User.db.host='service';
 assert.equal((await f.run(1)).status,503);
 f.User.db.host='127.0.0.1'; f.env.STOREFRONT_CAS_SANDBOX_ENABLED='false';
 assert.equal((await f.run(1)).status,503);
 assert.equal(f.reads(),0);
 assert.equal(f.ops.length,0);
});
test('one conditional Mongo operation debits, appends ledger and delivers canonical virtual items',async()=>{
 const f=fixture();
 const result=await f.run(3,sky,{items:[frost,sky],expectedTPG:15});
 assert.equal(result.status,200);
 const d=f.users.get(A), write=f.ops[0];
 assert.equal(f.ops.length,1);
 assert.deepEqual(write.criteria.balance,{$eq:20,$gte:15});
 assert.equal(write.criteria.accountId,A);
 assert.deepEqual(write.criteria.poolRoyalInventory,{$exists:false});
 assert.deepEqual(write.update.$inc,{balance:-15});
 assert.deepEqual(d.poolRoyalInventory,{cue:['sky']});
 assert.deepEqual(d.snookerRoyalInventory,{cue:['frost']});
 assert.equal(d.balance,5);
 assert.equal(d.transactions.length,1);
 assert.equal(d.transactions[0].transactionId,result.body.transactionId);
 assert.equal(f.users.get(B).balance,20);
});
test('parallel/reordered identical intent and later price-table change replay one receipt',async()=>{
 const f=fixture();
 const options={items:[sky,frost],expectedTPG:15};
 const outcomes=await Promise.all([f.run(5,sky,options),f.run(5,sky,{...options,items:[frost,sky]})]);
 assert.ok(outcomes.every(x=>x.status===200));
 assert.equal(outcomes.filter(x=>!x.body.replayed).length,1);
 assert.equal(new Set(outcomes.map(x=>x.body.transactionId)).size,1);
 f.catalog.set(key(sky),{...sky,price:11});
 const replay=await f.run(5,sky,options);
 assert.deepEqual(replay,{status:200,body:{...outcomes[0].body,replayed:true}});
 assert.equal((await f.run(5,sky,{...options,expectedTPG:19})).body.error,'request_conflict');
 const other=await f.run(5,sky,{...options,resolvedAccountId:B,expectedTPG:19});
 assert.notEqual(other.body.transactionId,replay.body.transactionId);
 assert.equal(f.users.get(A).transactions.length,1);
 assert.equal(f.users.get(A).balance,5);
});
test('parallel valid orders cannot exceed the same spendable balance',async()=>{
 const f=fixture({balance:10});
 const outcomes=await Promise.all([f.run(6,sky),f.run(7,frost)]);
 assert.deepEqual(outcomes.map(x=>x.status).sort(),[200,409]);
 assert.equal(outcomes.find(x=>x.status===409).body.error,'insufficient_balance');
 assert.equal(f.users.get(A).transactions.length,1);
 assert.ok([2,3].includes(f.users.get(A).balance));
});
test('inventory-only update wins its initial conflict and survives the purchase retry',async()=>{
 const f=fixture({beforeWrite:(doc,n)=>{if(n===1)doc.poolRoyalInventory={cue:['earned']};}});
 assert.equal((await f.run(8)).status,200);
 assert.equal(f.ops.length,2);
 assert.deepEqual(f.ops[1].criteria.poolRoyalInventory,{$exists:true,$eq:{cue:['earned']}});
 assert.deepEqual(f.users.get(A).poolRoyalInventory,{cue:['earned','sky']});
 assert.equal(f.users.get(A).balance,13);
});
test('declared quote, unsupported or owned items, and reconciliation never write',async()=>{
 const f=fixture();
 assert.equal((await f.run(9,{...sky,price:1})).body.error,'checkout_price_changed');
 assert.equal((await f.run(10,sky,{items:[sky,sky],expectedTPG:14})).body.error,'invalid_checkout');
 assert.equal((await f.run(11,item('poolroyale','cue','absent',7))).body.error,'item_unavailable');
 f.users.get(A).poolRoyalInventory={cue:['sky']};
 assert.equal((await f.run(12)).body.error,'ownership_review_required');
 f.users.get(A).transactions.push({amount:25,status:'pending'});
 assert.equal((await f.run(13,frost)).body.error,'wallet_reconciliation_required');
 assert.equal(f.ops.length,0);
});
test('consistent contention is bounded and cannot report success without writing',async()=>{
 const f=fixture({permit:false});
 assert.deepEqual(await f.run(14),{status:409,body:{error:'wallet_retry_required'}});
 assert.equal(f.ops.length,4);
 assert.equal(f.reads(),4);
 assert.equal(f.users.get(A).balance,20);
});
