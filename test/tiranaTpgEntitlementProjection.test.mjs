import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {submitSandboxGearIntent} from '../webapp/src/games/tiranastreets-november/sandboxCheckoutIntent.mjs';
import {createCampaign, CHAPTER_IDS} from '../webapp/src/games/tiranastreets-november/street-career/campaignCore.mjs';
import {restoreCheckpoint} from '../webapp/src/games/tiranastreets-november/street-career/checkpointCore.mjs';
import {loadSandboxPermanentEntitlements as loadEntitlements, projectSandboxPermanentEntitlements as project} from '../webapp/src/games/tiranastreets-november/sandboxPermanentEntitlements.mjs';
import {checkoutTiranaStore, quoteTiranaStore} from '../bot/utils/tiranaStoreCheckout.js';

const A='synthetic-a',B='synthetic-b', SIDEARM='sigsauerTacticalAttack', ARMOR='armorCarrier', SCOPE='scope4x';
const item=(id,priceTPG)=>({sku:'tirana-'+id,entitlementId:id,priceTPG});
const allowed=[item(SIDEARM,7),item(ARMOR,4),item(SCOPE,4)];
const catalogue = new Map(allowed.map(x=>[x.sku,x]));
const session=(accountScope=A,epoch=1)=>({accountScope,epoch});
const starter={id:'starter',category:'rifle',magazine:10};
const campaign=createCampaign(CHAPTER_IDS.map(id=>({id,reward:11})),[starter,
  {id:SIDEARM,category:'sidearm',magazine:12},{id:ARMOR,category:'equipment',magazine:0},
  {id:SCOPE,category:'equipment',magazine:0}],starter.id);

function server(){
 const users=new Map([A,B].map(accountId=>[accountId,{accountId,balance:20,tiranaStoreEntitlements:[]}]));
 const writes=[];
 const io=id=>({catalog:catalogue,load:async()=>structuredClone(users.get(id)),resolveBalance:a=>a.balance,
  atomicDebit:async({account,receipt,transaction})=>{
   const old=users.get(id);
   if(old.balance!==account.balance||old.tiranaStoreEntitlements.some(x=>x.requestId===receipt.requestId))return null;
   const state={...old,balance:old.balance-receipt.priceTPG,tiranaStoreEntitlements:[...old.tiranaStoreEntitlements,receipt]};
   users.set(id,state); writes.push(transaction); return structuredClone(state);
  }});
 const get=id=>async path=>{
  assert.equal(path,'/api/store/tirana-streets');
  return (await quoteTiranaStore(io(id))).body;
 };
 const buyId=(id,x,requestId,expectedPriceTPG=x.priceTPG)=>checkoutTiranaStore({...io(id),sku:x.sku,expectedPriceTPG,requestId});
 return {get,writes,buyId,buy:(id,x,n)=>buyId(id,x,'00000000-0000-4000-8000-'+String(n).padStart(12,'0'))};
}
const assertNoAmmo = view => assert.deepEqual(view.inventory[SIDEARM],{ammo:0,reserve:0});

test('paid permanent ownership survives real campaign apply on retry and Return to Explore without entering the save',async()=>{
 const account=server();
 assert.equal((await account.buy(A,allowed[0],1)).status,200);
 assert.equal((await account.buy(A,allowed[1],2)).status,200);
 const s=session();
 const snapshot=await loadEntitlements({get:account.get(A),getSession:()=>s});
 const player={}; let p=campaign.fresh();
 campaign.apply(player,p.loadout);
 assertNoAmmo(project(player.inventory,snapshot,s));
 assert.deepEqual(project(player.inventory,snapshot,s).inventory[ARMOR],{ammo:0,reserve:0});
 assert.equal(player.weapon,starter.id);
 p=campaign.begin(p,'first-shift');
 campaign.apply(player,p.active.checkpoint);
 const sim={player,claimed:new Set(),loot:[],world:{clearance:()=>true},state:{npcs:[]},body:{},intent:{},job:{},mission:{id:p.active.id}};
 assert.equal(restoreCheckpoint(sim,{player:{...player,x:0,z:0,heading:0,health:100},index:0,elapsed:12,job:{tutorial:[]},defeated:[]},campaign.apply),true);
 assert.equal(player.inventory[SIDEARM],undefined);
 assertNoAmmo(project(player.inventory,snapshot,s));
 p=campaign.abandon(p);
 campaign.apply(player,p.loadout);
 assertNoAmmo(project(player.inventory,snapshot,s));
 assert.equal(player.inventory[SIDEARM],undefined);
 const memory=new Map(), storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 assert.equal(campaign.save(storage,campaign.saveExplore(p,player)),true);
 assert.equal(campaign.load(storage).loadout.inventory[SIDEARM],undefined);
 assert.equal(campaign.load(storage).loadout.inventory[ARMOR],undefined);
 assert.equal(account.writes.length,2);
});

test('clean same-account browser sees existing ownership with zero ammo and never makes a purchase',async()=>{
 const account=server();
 await account.buy(A,allowed[0],1);
 const browser1=session(A,13), browser2=session(A,39);
 const one=await loadEntitlements({get:account.get(A),getSession:()=>browser1});
 const two=await loadEntitlements({get:account.get(A),getSession:()=>browser2});
 assertNoAmmo(project(campaign.fresh().loadout.inventory,one,browser1));
 assertNoAmmo(project(campaign.fresh().loadout.inventory,two,browser2));
 assert.equal(project(campaign.fresh().loadout.inventory,one,browser2).inventory[SIDEARM],undefined);
 assert.equal(account.writes.length,1);
});

test('account switches or session rotation with an in-flight quote cannot expose the previous account’s items',async()=>{
 const account=server();await account.buy(A,allowed[0],1);
 let s=session(A,1);
 const snapshot=await loadEntitlements({get:account.get(A),getSession:()=>s});
 const pending=loadEntitlements({get:async path=>{s=session(B,2);return account.get(A)(path);},getSession:()=>s});
 assert.equal(await pending,null);
 assert.equal(project({},snapshot,s).inventory[SIDEARM],undefined);
 assert.equal(await loadEntitlements({get:account.get(A),getSession:()=>s}),null);
 s=session(A,3);
 const rotates=loadEntitlements({get:async path=>{s=session(A,4);return account.get(A)(path);},getSession:()=>s});
 assert.equal(await rotates,null);
 assert.equal(project({},snapshot,s).inventory[SIDEARM],undefined);
});

test('locally earned copies keep all existing rounds through overlay, account switch and save',async()=>{
 const account=server();await account.buy(A,allowed[0],1);
 const s=session(), local=campaign.fresh(), player={};
 local.loadout.inventory[SIDEARM]={ammo:2,reserve:3};
 local.loadout.weapon=SIDEARM;
 campaign.apply(player,local.loadout);
 const snapshot=await loadEntitlements({get:account.get(A),getSession:()=>s});
 const view=project(player.inventory,snapshot,s);
 assert.notStrictEqual(view.inventory[SIDEARM],player.inventory[SIDEARM]);
 assert.deepEqual(view.inventory[SIDEARM],{ammo:2,reserve:3});
 assert.deepEqual(view.accountOnly,[]);
 assert.deepEqual(project(player.inventory,snapshot,session(B)).inventory[SIDEARM],{ammo:2,reserve:3});
 assert.equal(player.weapon,SIDEARM);
 assert.deepEqual(campaign.saveExplore(local,player).loadout.inventory[SIDEARM],{ammo:2,reserve:3});
});

test('unapproved or malformed quoted entitlements, ammo packs and reconstructed snapshots cannot be projected',async()=>{
 const fixtures=[
  {sku:'ammo-pack',entitlementId:'ammo',priceTPG:1},
  {sku:'tirana-scope4x',entitlementId:'fake',priceTPG:1},
  {sku:'tirana-c4Charge',entitlementId:'c4Charge',priceTPG:1}
 ];
 const s=session();
 const snapshot=await loadEntitlements({get:async()=>({accountScope:A,items:fixtures,owned:fixtures.map(x=>x.sku)}),getSession:()=>s});
 assert.deepEqual(project({},snapshot,s).accountOnly,[]);
 assert.equal(project({}, {accountScope:A,epoch:1,ids:[SIDEARM]},s).inventory[SIDEARM],undefined);
 assert.equal(await loadEntitlements({get:async()=>({error:'forbidden',accountScope:A,items:allowed,owned:[allowed[0].sku]}),getSession:()=>s}),null);
});

/** DOM fixture only: this deliberately does not mount or enable the live Arsenal. */
async function clickFixture({account, storage, post, getSession}) {
 const {JSDOM}=createRequire(new URL('../webapp/package.json',import.meta.url))('jsdom');
 const {window}=new JSDOM('<button data-action="buy">Buy</button><button data-action="retry-payment">Retry payment</button><button data-action="retry-mission">Retry mission</button><button data-action="explore">Return to Explore</button><output aria-label="Inventory"></output>');
 const d=window.document;
 const visible=d.querySelector('output');
 let settled, snapshot=null, selected=null, idSequence=0;
 let progress=campaign.begin(campaign.fresh(),'first-shift');
 const player={};
 campaign.apply(player,progress.active.checkpoint);
 const sim={player,claimed:new Set(),loot:[],world:{clearance:()=>true},state:{npcs:[]},body:{},intent:{},job:{},mission:{id:progress.active.id}};
 const view=()=>project(player.inventory,snapshot,getSession());
 const render=()=>{
  const current=view();
  visible.replaceChildren(...Object.entries(current.inventory).map(([id,entry])=>{
    const button=d.createElement('button');button.dataset.item=id;button.textContent=id;
    button.addEventListener('click',()=>{if(Object.hasOwn(view().inventory,id)) selected=id;});
    button.dataset.ammo=String(entry.ammo);
    return button;
  }));
  if(selected && !Object.hasOwn(current.inventory,selected))selected=null;
 };
 const buy=async retry=>{
  const captured={...getSession()};
  const guard=()=>getSession().epoch===captured.epoch ? getSession().accountScope : null;
  const result=await submitSandboxGearIntent({retry,confirmedSku:allowed[0].sku,
   confirmedPrice:allowed[0].priceTPG,accountScope:captured.accountScope,getAccountScope:guard,
   storage,locks:{request:async(_key,work)=>work()},
   newKey:()=> '00000000-0000-4000-8000-'+String(++idSequence).padStart(12,'0'),
   post:(url,intent)=>post(captured.accountScope,url,intent)});
  if (!result.error && guard()===captured.accountScope)
   snapshot=await loadEntitlements({get:account.get(captured.accountScope),getSession});
  render();
  return result;
 };
 for(const [key,handler] of Object.entries({
  buy:()=>buy(false), 'retry-payment':()=>buy(true),
  'retry-mission':()=>{assert.equal(restoreCheckpoint(sim,{player:{...player,x:0,z:0,heading:0,health:100},index:0,
    elapsed:12,job:{tutorial:[]},defeated:[]},campaign.apply),true); render();},
  explore:()=>{progress=campaign.abandon(progress);campaign.apply(player,progress.loadout);render();}
 })) d.querySelector('[data-action="'+key+'"]').addEventListener('click',()=>{
   settled=Promise.resolve().then(handler);
 });
 render();
 return {
  close:()=>window.close(),render,player,
  selected:()=>selected, item:id=>visible.querySelector('[data-item="'+id+'"]'),
  click:async key=>{settled=null;d.querySelector('[data-action="'+key+'"]').click();assert.ok(settled);return settled;},
  save:()=>{assert.equal(campaign.save(storage,campaign.saveExplore(progress,player)),true);return campaign.load(storage);}
 };
}
const webStorage=()=>{
 const values=new Map();
 return {getItem:key=>values.get(key)??null,setItem:(key,val)=>values.set(key,val),removeItem:key=>values.delete(key)};
};
const transport=(account,record=()=>{})=>async (scope,url,intent)=>{
 assert.equal(url,'/api/store/tirana-streets/purchase');
 record({...intent});
 return (await account.buyId(scope,allowed[0],intent.requestId,intent.expectedPriceTPG)).body;
};

test('sandbox DOM: lost buy reply, button retry, mission retry and Explore deliver exactly one virtual item',async t=>{
 const account=server(), storage=webStorage(), sent=[];
 const actualPost=transport(account,body=>sent.push(body));
 let lose=true;
 const f=await clickFixture({account,storage,getSession:()=>session(),post:async (...args)=>{
  const result=await actualPost(...args);
  if(lose){lose=false;throw Error('simulated disconnect after write');}
  return result;
 }});
 t.after(f.close);
 assert.equal(f.item(SIDEARM),null);
 assert.deepEqual(await f.click('buy'),{error:'checkout_retry_same_request'});
 assert.equal(f.item(SIDEARM),null,'no speculative delivery on lost response');
 const receipt=await f.click('retry-payment');
 assert.equal(receipt.replayed,true);
 assert.deepEqual(sent[0],sent[1]);
 assert.equal(account.writes.length,1);
 assert.equal(f.item(SIDEARM).dataset.ammo,'0');
 f.item(SIDEARM).click();
 assert.equal(f.selected(),SIDEARM,'selection is display only in this DOM fixture');
 await f.click('retry-mission');
 assert.equal(f.item(SIDEARM).dataset.ammo,'0');
 await f.click('explore');
 assert.equal(f.item(SIDEARM).dataset.ammo,'0');
 assert.equal(f.player.inventory[SIDEARM],undefined);
 assert.equal(f.save().loadout.inventory[SIDEARM],undefined);
 assert.equal(account.writes.length,1);
 assert.deepEqual(await f.click('retry-payment'),{error:'no_pending_checkout'});
});

test('sandbox DOM: pending response cannot deliver into another signed account',async t=>{
 const account=server(), storage=webStorage();
 let current=session(A,1);
 const actualPost=transport(account);
 const f=await clickFixture({account,storage,getSession:()=>current,post:async(...args)=>{
  const result=await actualPost(...args);
  current=session(B,2);
  return result;
 }});
 t.after(f.close);
 assert.deepEqual(await f.click('buy'),{error:'account_changed'});
 assert.equal(f.item(SIDEARM),null);
 assert.deepEqual(await f.click('retry-payment'),{error:'no_pending_checkout'});
 assert.equal(account.writes.length,1);
 assert.ok(storage.getItem('tirana-sandbox-checkout:v1:'+A),'original account can recover');
 assert.equal(storage.getItem('tirana-sandbox-checkout:v1:'+B),null);
});
