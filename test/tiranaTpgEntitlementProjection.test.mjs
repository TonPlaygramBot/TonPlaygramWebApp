import assert from 'node:assert/strict';
import test from 'node:test';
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
 return {get,writes,buy:(id,x,n)=>checkoutTiranaStore({...io(id),sku:x.sku,expectedPriceTPG:x.priceTPG,
   requestId:'00000000-0000-4000-8000-'+String(n).padStart(12,'0')})};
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
