import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutTiranaStore} from '../bot/utils/tiranaStoreCheckout.js';
import {submitSandboxGearIntent} from '../webapp/src/games/tiranastreets-november/sandboxCheckoutIntent.mjs';

const fixture = () => {
 let account = 'synthetic-a', balance=20, tail=Promise.resolve(), grants=[], posts=[], ledger=[];
 const memory = new Map(), keys=[
  '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002'
 ];
 const catalog=new Map([['gear-a',{sku:'gear-a',entitlementId:'gear-one',priceTPG:7}]]);
 const args={confirmedSku:'gear-a',confirmedPrice:7,accountScope:'synthetic-a',getAccountScope:()=>account,
  storage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
  locks:{request:(_,fn)=>{const next=tail.then(fn);tail=next.catch(()=>{});return next;}},
  newKey:()=>keys.shift(),
  post:async (url,intent)=>{
   posts.push(intent);
   assert.equal(url,'/api/store/tirana-streets/purchase');
   assert.equal(memory.size,1,'save intent before sending');
   const result=await checkoutTiranaStore({...intent,catalog,resolveBalance:a=>a.balance,
     load:async()=>({accountId:account,balance,tiranaStoreEntitlements:[...grants]}),
     atomicDebit:async({receipt,transaction})=>{balance-=receipt.priceTPG;grants.push(receipt);ledger.push(transaction);return {balance};}});
   return result.body;
  }
 };
 return {args,memory,posts,ledger,catalog,changeAccount:a=>{account=a;},run:overrides=>submitSandboxGearIntent({...args,...overrides})};
};

test('ambiguous paid response is recovered on reload with the same exact quote and one debit',async()=>{
 const f=fixture();
 const error=await f.run({post:async (...call)=>{await f.args.post(...call);throw Error('lost reply');}});
 assert.equal(error.error,'checkout_retry_same_request');
 assert.equal(f.memory.size,1);
 assert.equal((await f.run({confirmedSku:'gear-b'})).error,'checkout_pending');
 f.catalog.delete('gear-a');
 const restored=await f.run({retry:true,confirmedSku:undefined,confirmedPrice:undefined,newKey:()=>assert.fail('minted second key')});
 assert.equal(restored.replayed,true);
 assert.equal(restored.receipt.entitlementId,'gear-one');
 assert.deepEqual(f.posts[0],f.posts[1]);
 assert.equal(f.ledger.length,1);
 assert.equal(f.memory.size,0);
});

test('a changed displayed quote cannot debit the account',async()=>{
 const f=fixture();
 f.catalog.get('gear-a').priceTPG=9;
 assert.equal((await f.run()).error,'checkout_price_changed');
 assert.equal(f.ledger.length,0);
 assert.equal(f.memory.size,0);
});

test('malformed success and an account switch do not grant or lose a pending intent',async()=>{
 const f=fixture();
 assert.equal((await f.run({post:async()=>({balance:0,receipt:{transactionId:'foreign'}})})).error,'checkout_retry_same_request');
 assert.equal(f.memory.size,1);
 const switched=await f.run({retry:true,post:async (...call)=>{const result=await f.args.post(...call);f.changeAccount('synthetic-b');return result;}});
 assert.equal(switched.error,'account_changed');
 assert.equal((await f.run({retry:true})).error,'account_changed');
 assert.equal(f.memory.size,1);
 f.changeAccount('synthetic-a');
 assert.equal((await f.run({retry:true})).replayed,true);
 assert.equal(f.ledger.length,1);
});

test('without working persistent storage or cross-tab locks no charge is submitted',async()=>{
 const f=fixture();
 assert.equal((await f.run({locks:null})).error,'checkout_unavailable');
 assert.equal((await f.run({storage:{...f.args.storage,setItem:()=>{}}})).error,'checkout_recovery_required');
 assert.equal(f.posts.length,0);
});

test('parallel submit attempts cannot charge an already-owned virtual item twice',async()=>{
 const f=fixture();
 const results=await Promise.all([f.run(),f.run()]);
 assert.equal(results.filter(x=>x.receipt).length,1);
 assert.equal(results.filter(x=>x.error==='already_owned').length,1);
 assert.equal(f.ledger.length,1);
});
