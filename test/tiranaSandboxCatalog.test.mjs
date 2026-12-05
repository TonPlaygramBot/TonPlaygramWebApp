import assert from 'node:assert/strict';
import test from 'node:test';
import {buildSandboxTiranaGearCatalog} from '../bot/utils/tiranaStoreSandboxCatalog.js';
import {checkoutTiranaStore} from '../bot/utils/tiranaStoreCheckout.js';
const make=(weaponId,category,priceTPG)=>({id:'tirana-'+weaponId,weaponId,category,priceTPG,available:true,displayName:weaponId});
const existing=make('polyMolotov01Attack','launcher',2900);
const scope=make('scope4x','equipment',1800);
const outside=make('unlistedItem','launcher',100);
const sku=existing.id;
const requestId='00000000-0000-4000-8000-000000009032';
test('Molotov offer is explicit in sandbox only and does not mutate shared catalog or other gear',()=>{
 const quoted=buildSandboxTiranaGearCatalog([scope,existing,outside]);
 assert.equal(quoted.size,2);
 assert.equal(quoted.get(scope.id).priceTPG,1800);
 assert.equal(quoted.get(sku).priceTPG,100);
 assert.equal(quoted.get(sku).delivery,'one_time_unlock');
 assert.equal(existing.priceTPG,2900);
 assert.equal(buildSandboxTiranaGearCatalog([existing,{...existing}]).has(sku),false);
 assert.equal(buildSandboxTiranaGearCatalog([{...existing,available:false}]).has(sku),false);
});
test('one hundred in-app TPG buys one durable arcade entitlement, never a refill',async()=>{
 const catalog=buildSandboxTiranaGearCatalog([existing]);
 let balance=200, committed, writes=0;
 const base={catalog,sku,requestId,expectedPriceTPG:100,load:async()=>({accountId:'fixture',balance,tiranaStoreEntitlements:committed?[committed]:[]}),
  resolveBalance:a=>a.balance,atomicDebit:async({receipt,transaction})=>{
   writes++;committed=receipt;balance+=transaction.amount;return {balance};
  }};
 const result=await checkoutTiranaStore(base);
 assert.equal(result.status,200);assert.equal(result.body.receipt.entitlementId,existing.weaponId);assert.equal(balance,100);
 assert.equal((await checkoutTiranaStore(base)).body.replayed,true);
 assert.equal((await checkoutTiranaStore({...base,requestId:'00000000-0000-4000-8000-000000009033'})).body.error,'already_owned');
 assert.equal(writes,1);
});
