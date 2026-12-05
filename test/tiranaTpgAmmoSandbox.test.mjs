import assert from 'node:assert/strict';
import test from 'node:test';
import { checkoutTiranaStore } from '../bot/utils/tiranaStoreCheckout.js';
import { commitStoreAmmo, readStoreAmmo, SANDBOX_AMMO } from '../bot/utils/tiranaStoreAmmo.js';
import { applyTiranaAmmoChange } from '../bot/utils/tiranaStoreAmmoMongo.js';

const id=(n)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const create=(balance=30)=>{
 const db=new Map(['player-a','player-b'].map(accountId=>[accountId,{accountId,balance,transactions:[],tiranaStoreEntitlements:[],tiranaAmmoReceipts:[]}]));
 const account=(who)=>structuredClone(db.get(who));
 const setup=(who)=>{
  const io={load:async()=>account(who),resolveBalance:user=>user.balance,
   atomicApply:async({account:user,priorReserve,priorReceiptCount,receipt,transaction})=>{
    const current=db.get(who);
    if(current.accountId!==user.accountId||priorReserve!==(current.tiranaAmmoReserve??0)||
      priorReceiptCount!==current.tiranaAmmoReceipts.length||
      current.tiranaAmmoReceipts.some(r=>r.requestId===receipt.requestId)||
      (transaction&&current.balance!==user.balance))return null;
    const next={...current,tiranaAmmoReserve:priorReserve+receipt.delta,tiranaAmmoReceipts:[...current.tiranaAmmoReceipts,receipt],
     balance:current.balance-(receipt.charge??0),transactions:transaction?[...current.transactions,transaction]:current.transactions};
    db.set(who,next);return structuredClone(next);
   },
   atomicDebit:async({account:user,receipt,transaction})=>{
    const current=db.get(who);
    if(current.accountId!==user.accountId||current.balance!==user.balance||
      current.tiranaStoreEntitlements.some(r=>r.requestId===receipt.requestId||r.sku===receipt.sku))return null;
    const next={...current,balance:current.balance-receipt.priceTPG,
     transactions:[...current.transactions,transaction],tiranaStoreEntitlements:[...current.tiranaStoreEntitlements,receipt]};
    db.set(who,next);return structuredClone(next);
   },
   catalog:new Map([['portable-item',{entitlementId:'synthetic-portable',priceTPG:12,type:'virtual-item'}]])};
  return { io, view:()=>readStoreAmmo(io.load), buy:n=>commitStoreAmmo({...io,action:'purchase',requestId:id(n),sku:SANDBOX_AMMO.sku}),
   consume:n=>commitStoreAmmo({...io,action:'consume',requestId:id(n)}),
   gear:n=>checkoutTiranaStore({...io,sku:'portable-item',requestId:id(n)}) };
 };
 return {setup,account};
};

test('signed inventory tracks a gear receipt and ammo pack against the same wallet',async()=>{
 const d=create(),a=d.setup('player-a');
 assert.equal((await a.view()).body.reserve,0);
 const gear=await a.gear(1),ammo=await a.buy(2);
 assert.equal(gear.status,200);assert.equal(ammo.status,200);
 const s=d.account('player-a');assert.equal(s.balance,30-12-SANDBOX_AMMO.priceTPG);
 assert.equal(s.transactions[0].game,undefined);
 assert.equal(s.transactions[1].game,undefined);
 const gearItem=JSON.parse(s.transactions[0].items[0]);
 assert.equal(gearItem.slug,'tiranastreets');
 assert.equal(gearItem.price,12);
 const ammoItem=JSON.parse(s.transactions[1].items[0]);
 assert.deepEqual(ammoItem,{slug:'tiranastreets',type:'sandbox-ammo',optionId:SANDBOX_AMMO.sku,price:SANDBOX_AMMO.priceTPG});
 assert.equal(s.transactions[1].transactionId,ammo.body.receipt.transactionId);
 assert.equal(s.tiranaStoreEntitlements[0].transactionId,gear.body.receipt.transactionId);
 assert.equal(s.tiranaAmmoReserve,SANDBOX_AMMO.rounds);
});

test('cross-device replay returns one paid reserve and one consumption',async()=>{
 const d=create(),first=d.setup('player-a'),second=d.setup('player-a');
 const buys=await Promise.all([first.buy(1),second.buy(1)]);
 assert.equal(buys.filter(x=>x.body.replayed===false).length,1);
 const uses=await Promise.all([first.consume(2),second.consume(2)]);
 assert.equal(uses.filter(x=>x.body.replayed===false).length,1);
 assert.equal((await second.view()).body.reserve,SANDBOX_AMMO.rounds-1);
 assert.equal(d.account('player-a').transactions.length,1);
 assert.equal(d.account('player-a').balance,30-SANDBOX_AMMO.priceTPG);
 assert.equal((await first.consume(1)).body.error,'request_conflict');
});

test('same request id cannot read, spend, grant or consume another account’s reserve',async()=>{
 const d=create(),a=d.setup('player-a'),b=d.setup('player-b');
 const first=await a.buy(1);
 assert.equal((await b.consume(1)).body.error,'out_of_ammo');
 assert.equal((await b.view()).body.reserve,0);
 const second=await b.buy(1);
 assert.notEqual(first.body.receipt.transactionId,second.body.receipt.transactionId);
 assert.equal((await a.consume(2)).body.reserve,SANDBOX_AMMO.rounds-1);
 assert.equal((await b.view()).body.reserve,SANDBOX_AMMO.rounds);
});

test('failed or ambiguous purchase never detaches debit from delivery',async()=>{
 const d=create(),a=d.setup('player-a'),original=a.io.atomicApply;
 a.io.atomicApply=async()=>{throw Error('aborted');};
 await assert.rejects(a.buy(1),/aborted/);
 assert.equal(d.account('player-a').transactions.length,0);
 assert.equal((await a.view()).body.reserve,0);
 a.io.atomicApply=async x=>{await original(x);throw Error('response lost');};
 await assert.rejects(a.buy(1),/response lost/);
 a.io.atomicApply=original;
 assert.equal((await a.buy(1)).body.replayed,true);
 assert.equal((await a.view()).body.reserve,SANDBOX_AMMO.rounds);
 assert.equal(d.account('player-a').transactions.length,1);
});

test('different requests cannot overspend a wallet or concurrently consume the final round',async()=>{
 const d=create(SANDBOX_AMMO.priceTPG),a=d.setup('player-a');
 const purchases=await Promise.all([a.buy(1),a.buy(2)]);
 assert.equal(purchases.filter(x=>x.status===200).length,1);
 for(let n=0;n<SANDBOX_AMMO.rounds-1;n++)assert.equal((await a.consume(n+10)).status,200);
 const uses=await Promise.all([a.consume(90),a.consume(91)]);
 assert.equal(uses.filter(x=>x.status===200).length,1);
 assert.equal(uses.filter(x=>x.body.error==='out_of_ammo').length,1);
 assert.equal((await a.view()).body.reserve,0);
 assert.equal(d.account('player-a').balance,0);
});

test('Mongo adapter commits money, ledger and pack together; consuming never writes balance',async()=>{
 const captures=[];
 const fake={findOneAndUpdate(...args){captures.push(args);return {lean:()=>null};}};
 const account={accountId:'signed-synthetic',balance:20,tiranaAmmoReserve:8};
 const base={account,priorReserve:8,priorReceiptCount:1};
 const receipt={action:'purchase',requestId:id(1),delta:SANDBOX_AMMO.rounds,charge:SANDBOX_AMMO.priceTPG};
 const ledger={transactionId:'synthetic',amount:-SANDBOX_AMMO.priceTPG};
 await applyTiranaAmmoChange(fake,{telegramId:12},{...base,receipt,transaction:ledger});
 const [where,write]=captures[0];assert.equal(where.telegramId,12);
 assert.equal(where.tiranaAmmoReserve,8);
 assert.deepEqual(where['tiranaAmmoReceipts.requestId'],{$ne:id(1)});
 assert.deepEqual(where.balance,{$eq:20,$gte:SANDBOX_AMMO.priceTPG});
 assert.deepEqual(write,{$inc:{tiranaAmmoReserve:SANDBOX_AMMO.rounds,balance:-SANDBOX_AMMO.priceTPG},$push:{tiranaAmmoReceipts:receipt,transactions:ledger}});
 await applyTiranaAmmoChange(fake,{telegramId:12},{...base,receipt:{action:'consume',requestId:id(2),delta:-1},transaction:null});
 assert.deepEqual(captures[1][1].$inc,{tiranaAmmoReserve:-1});
 assert.equal(captures[1][1].$push.transactions,undefined);
});
