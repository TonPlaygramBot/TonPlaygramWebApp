import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutTiranaStore,tiranaStoreSandboxEnabled} from '../bot/utils/tiranaStoreCheckout.js';
import {commitStoreAmmo,SANDBOX_AMMO} from '../bot/utils/tiranaStoreAmmo.js';
import {applyTiranaStoreDebit} from '../bot/utils/tiranaStoreMongo.js';
import {applyTiranaAmmoChange} from '../bot/utils/tiranaStoreAmmoMongo.js';

const requestId='00000000-0000-4000-8000-000000000322';
const account={accountId:'synthetic',balance:50,tiranaAmmoReserve:8};
const owner={telegramId:12};
const catalog=new Map([['gear',{entitlementId:'gear',priceTPG:12}]]);

test('both checkout families reject an id committed to the other without a write',async()=>{
 const noWrite=()=>assert.fail('should not write');
 const gear=await checkoutTiranaStore({load:async()=>({...account,tiranaAmmoReceipts:[{requestId}]}),
   resolveBalance:a=>a.balance,atomicDebit:noWrite,requestId,sku:'gear',catalog});
 const ammo=await commitStoreAmmo({load:async()=>({...account,tiranaStoreEntitlements:[{requestId}]}),
   resolveBalance:a=>a.balance,atomicApply:noWrite,requestId,sku:SANDBOX_AMMO.sku,action:'purchase'});
 assert.deepEqual([gear.body.error,ammo.body.error],['request_conflict','request_conflict']);
});
test('both conditional Mongo writes check the opposing receipt in the same debit filter',()=>{
 const writes=[];
 const User={findOneAndUpdate(where,update){writes.push({where,update});return {lean:()=>null};}};
 const receipt={requestId,sku:'gear',priceTPG:12,charge:SANDBOX_AMMO.priceTPG,delta:SANDBOX_AMMO.rounds};
 const transaction={transactionId:'sandbox-fixture'};
 applyTiranaStoreDebit(User,owner,{account,receipt,transaction});
 applyTiranaAmmoChange(User,owner,{account,receipt,transaction,priorReserve:8,priorReceiptCount:0});
 for(const {where,update} of writes){
  assert.equal(where.accountId,account.accountId);
  assert.deepEqual(where['tiranaAmmoReceipts.requestId'],{$ne:requestId});
  assert.deepEqual(where['tiranaStoreEntitlements.requestId'],{$ne:requestId});
  assert.equal(update.$push.transactions,transaction);
  assert.ok(update.$inc.balance<0);
 }
});
test('no production environment can activate the isolated checkout',()=>{
 const mongo={readyState:1,host:'127.0.0.1',name:'test_tirana_tpg_local'};
 assert.equal(tiranaStoreSandboxEnabled({NODE_ENV:'production',TIRANA_TPG_SANDBOX_ENABLED:'true'},mongo),false);
 assert.equal(tiranaStoreSandboxEnabled({NODE_ENV:'test',TIRANA_TPG_SANDBOX_ENABLED:'true'},{...mongo,name:'production'}),false);
 assert.equal(tiranaStoreSandboxEnabled({NODE_ENV:'test',TIRANA_TPG_SANDBOX_ENABLED:'true'},mongo),true);
});
