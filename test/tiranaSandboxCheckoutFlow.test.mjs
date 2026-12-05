import test from 'node:test';
import assert from 'node:assert/strict';
import {createTiranaVirtualCheckout} from '../webapp/src/games/tiranastreets-november/weaponStoreCheckout.mjs';
import {checkoutTiranaStore,TIRANA_WALLET_ECONOMY} from '../bot/utils/tiranaStoreCheckout.js';
const sku='tirana-scope4x', item={sku,entitlementId:'scope4x',priceTPG:1800};
const uuid=()=> '00000000-0000-4000-8000-000000001002';
function flow(){
 const pending=new Map(), ledger=[];let session='signed-fixture-a',loseReply=true,balance=5000,used=[];
 const client=createTiranaVirtualCheckout({
  sessionId:()=>session,uuid,storage:{getItem:key=>pending.get(key),setItem:(k,v)=>pending.set(k,v),removeItem:k=>pending.delete(k)},
  get:async()=>({accountId:session,economy:TIRANA_WALLET_ECONOMY,spendable:balance,items:[item],owned:ledger.length?[sku]:[]}),
  post:async (_path,body)=>{
   used.push(body);
   const result=await checkoutTiranaStore({...body,catalog:new Map([[sku,item]]),
    load:async()=>({accountId:'fixture',balance,tiranaStoreEntitlements:ledger,tiranaAmmoReceipts:[]}),
    resolveBalance:a=>a.balance,atomicDebit:async change=>{ledger.push(change.receipt);balance-=change.receipt.priceTPG;return {balance};}
   });
   if(loseReply){loseReply=false;return {error:'Network request failed'};}
   return result.body;
  }
 });
 return {client,pending,ledger,used,switchAccount:()=>{session='signed-fixture-b';}};
}
test('virtual gear uses a server quote, repeats exact retry ID and restores only confirmed ownership',async()=>{
 const f=flow(),before=await f.client.quote();
 assert.deepEqual(before.ownedWeaponIds,[]);
 assert.equal(before.balanceTPG,5000);
 await assert.rejects(f.client.buy(before,sku),/not confirmed/);
 assert.equal(f.pending.size,1);
 const restored=await f.client.buy(before,sku);
 assert.deepEqual(f.used,[{sku,requestId:uuid(),expectedPriceTPG:1800},{sku,requestId:uuid(),expectedPriceTPG:1800}]);
 assert.deepEqual(restored.ownedWeaponIds,['scope4x']);
 assert.equal(restored.balanceTPG,3200);
 assert.equal(f.ledger.length,1);
 assert.equal(f.pending.size,0);
 assert.deepEqual((await f.client.quote()).ownedWeaponIds,['scope4x']);
});
test('price changes can only veto a debit, never choose or override a charge',async()=>{
 const response=await checkoutTiranaStore({sku,requestId:uuid(),expectedPriceTPG:1799,catalog:new Map([[sku,item]]),
  load:async()=>({accountId:'fixture',balance:5000}),resolveBalance:a=>a.balance,atomicDebit:()=>assert.fail('unexpected debit')
 });
 assert.equal(response.body.error,'price_changed');
});
test('account change invalidates a previously quoted purchase',async()=>{
 const f=flow(),quote=await f.client.quote();
 f.switchAccount();
 await assert.rejects(f.client.buy(quote,sku),/Account changed/);
 assert.deepEqual(f.used,[]);
 assert.equal(f.ledger.length,0);
});
