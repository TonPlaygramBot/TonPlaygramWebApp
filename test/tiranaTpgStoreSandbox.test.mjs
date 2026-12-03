import test from 'node:test';
import assert from 'node:assert/strict';
import { checkoutTiranaStore, quoteTiranaStore, tiranaStoreSandboxEnabled } from '../bot/utils/tiranaStoreCheckout.js';
import { applyTiranaStoreDebit } from '../bot/utils/tiranaStoreMongo.js';

const key='f84c1df2-1d65-4f1f-a248-2641316272db', key2='89a217d8-1f1b-411f-bb31-326436dda0da';
const catalog=new Map([
 ['gear-a',{sku:'gear-a',entitlementId:'gear-one',priceTPG:7}],
 ['gear-b',{sku:'gear-b',entitlementId:'gear-two',priceTPG:4}]
]);
const fixture=(balance=20,overrides={})=>{
 let stored={accountId:'synthetic-a',balance,transactions:[],tiranaStoreEntitlements:[],...overrides};
 const io={
  catalog, load:async()=>structuredClone(stored), resolveBalance:a=>a.balance,
  atomicDebit:async({account,receipt,transaction})=>{
   if(stored.balance!==account.balance || stored.tiranaStoreEntitlements.some(x=>x.sku===receipt.sku||x.requestId===receipt.requestId))return null;
   stored={...stored,balance:stored.balance-receipt.priceTPG,
    transactions:[...stored.transactions,transaction],tiranaStoreEntitlements:[...stored.tiranaStoreEntitlements,receipt]};
   return structuredClone(stored);
  }
 };
 return { io, read:()=>structuredClone(stored), buy:(sku,requestId=key,expectedPriceTPG=io.catalog.get(sku)?.priceTPG ?? 1)=>checkoutTiranaStore({...io,sku,requestId,expectedPriceTPG}) };
};

test('synthetic gate cannot enable production, unknown or external databases',()=>{
 const flag={TIRANA_TPG_SANDBOX_ENABLED:'true',NODE_ENV:'test'};
 const mongo={readyState:1,host:'localhost',name:'test_tirana_tpg_integration'};
 assert.equal(tiranaStoreSandboxEnabled(flag,mongo),true);
 for(const [e,m] of [[{...flag,NODE_ENV:'production'},mongo],[flag,{...mongo,host:'db.example.test'}],[flag,{...mongo,name:'wallet'}],[flag,{...mongo,readyState:0}],[{...flag,TIRANA_TPG_SANDBOX_ENABLED:'false'},mongo]])assert.equal(tiranaStoreSandboxEnabled(e,m),false);
});

test('one server-priced debit, ledger receipt and lasting entitlement under identical parallel requests',async()=>{
 const f=fixture();
 const [a,b]=await Promise.all([f.buy('gear-a'),f.buy('gear-a',key.toUpperCase())]);
 assert.equal(a.status,200);assert.equal(b.status,200);
 assert.equal(a.body.receipt.transactionId,b.body.receipt.transactionId);
 assert.equal([a,b].filter(result=>result.body.replayed===false).length,1);
 assert.equal(f.read().balance,13);
 assert.equal(f.read().transactions[0].amount,-7);
 assert.equal(f.read().tiranaStoreEntitlements.length,1);
 assert.equal((await f.buy('gear-b')).body.error,'request_conflict');
 assert.equal((await f.buy('gear-a',key2)).body.error,'already_owned');
 assert.equal(f.read().transactions.length,1);
});

test('idempotency keys are bound to accounts even under a same-key purchase',async()=>{
 const a=fixture(),b=fixture(20,{accountId:'synthetic-b'});
 const [first,second]=await Promise.all([a.buy('gear-a'),b.buy('gear-a')]);
 assert.notEqual(first.body.receipt.transactionId,second.body.receipt.transactionId);
});

test('when commit is definitely not applied, no ledger charge or ownership and retry works',async()=>{
 const f=fixture(),original=f.io.atomicDebit;
 f.io.atomicDebit=async()=>{throw new Error('transaction aborted')};
 await assert.rejects(f.buy('gear-a'),/aborted/);
 assert.equal(f.read().balance,20);assert.equal(f.read().transactions.length,0);
 assert.equal(f.read().tiranaStoreEntitlements.length,0);
 f.io.atomicDebit=original;
 assert.equal((await f.buy('gear-a')).status,200);
});

test('lost response after atomic commit replays receipt without another charge or grant',async()=>{
 const f=fixture(),original=f.io.atomicDebit;
 f.io.atomicDebit=async change=>{await original(change);throw new Error('reply lost');};
 await assert.rejects(f.buy('gear-a'),/reply lost/);
 f.io.atomicDebit=original;
 const replay=await f.buy('gear-a');
 assert.equal(replay.body.replayed,true);
 assert.equal(f.read().balance,13);assert.equal(f.read().transactions.length,1);
});

test('no balance mutation for invalid, unavailable, insufficient, legacy, or blocked checkout',async()=>{
 const f=fixture(5);
 assert.equal((await f.buy('gear-a')).body.error,'insufficient_balance');
 assert.equal((await f.buy('ammo')).body.error,'item_unavailable');
 assert.equal((await f.buy('gear-b','invalid')).status,400);
 assert.equal(f.read().balance,5);
 assert.equal(f.read().transactions.length,0);
 const other=fixture(20,{tiranaStreetsInventory:{items:['gear-one']}});
 assert.equal((await other.buy('gear-a')).body.error,'ownership_review_required');
 assert.equal((await fixture(20,{isBanned:true}).buy('gear-a')).status,404);
 const view=await quoteTiranaStore({...f.io,resolveBalance:()=>6});
 assert.equal(view.body.balance,6);
 assert.equal(view.body.spendable,null);
 f.io.resolveBalance=()=>100;
 assert.equal((await f.buy('gear-b')).body.error,'wallet_reconciliation_required');
});

test('storage writes balance, ledger and entitlement together under ownership/balance/replay guards',async()=>{
 let capture;
 const users={findOneAndUpdate(...args){capture=args;return {lean:()=>({balance:13})};}};
 const filter={telegramId:141};
 const receipt={requestId:key,priceTPG:7,sku:'gear-a'};
 const transaction={transactionId:'scoped-key',amount:-7};
 await applyTiranaStoreDebit(users,filter,{account:{accountId:'synthetic',balance:20},receipt,transaction});
 const [where,write]=capture;
 assert.equal(where.telegramId,141);
 assert.equal(where.accountId,'synthetic');
 assert.deepEqual(where.balance,{$eq:20,$gte:7});
 assert.deepEqual(where['tiranaStoreEntitlements.sku'],{$ne:'gear-a'});
 assert.deepEqual(where['tiranaStoreEntitlements.requestId'],{$ne:key});
 assert.deepEqual(write,{$inc:{balance:-7},$push:{transactions:transaction,tiranaStoreEntitlements:receipt}});
});

test('competing different SKUs cannot overspend the same synthetic wallet',async()=>{
 const f=fixture(7);
 const a=await Promise.all([f.buy('gear-a',key),f.buy('gear-b',key2)]);
 assert.equal(a.filter(r=>r.status===200).length,1);
 assert.equal(a.filter(r=>r.body.error==='insufficient_balance').length,1);
 assert.equal(f.read().transactions.length,1);
 assert.equal(f.read().tiranaStoreEntitlements.length,1);
 assert.ok(f.read().balance>=0);
});

test('a changed quote cannot debit, but an exact retry replays a paid receipt after a price change',async()=>{
 const f=fixture();
 f.io.catalog=new Map(catalog);
 f.io.catalog.set('gear-a',{...catalog.get('gear-a'),priceTPG:9});
 assert.equal((await f.buy('gear-a',key,7)).body.error,'checkout_price_changed');
 assert.equal((await f.buy('gear-a',key,0)).body.error,'invalid_checkout');
 assert.equal(f.read().balance,20);
 assert.equal(f.read().transactions.length,0);
 assert.equal((await f.buy('gear-a',key,9)).status,200);
 f.io.catalog.delete('gear-a');
 const replay=await f.buy('gear-a',key,9);
 assert.equal(replay.body.replayed,true);
 assert.equal((await f.buy('gear-a',key,7)).body.error,'request_conflict');
 assert.equal(f.read().balance,11);
 assert.equal(f.read().transactions.length,1);
});
