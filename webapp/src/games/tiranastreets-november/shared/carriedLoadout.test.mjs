import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeCarriedSlots,assignCarriedSlot,canSelectCarriedItem,pickCarriedItem,equipCarriedItem,holsterCarriedItem} from './carriedLoadout.mjs';
const catalog=new Map(['a','b','c','d','e','tool'].map(id=>[id,{category:id==='tool'?'equipment':'firearm'}]));
const make=()=>({inventory:Object.fromEntries(['a','b','c','d','e','tool'].map(id=>[id,{ammo:2,reserve:7}])),weapon:'c',reloadAt:0});
test('legacy loadout has exactly three slots and preserves active owned item',()=>{
 const p=make();
 assert.deepEqual(normalizeCarriedSlots(undefined,p.inventory,catalog,p.weapon),['c','a','b']);
 assert.deepEqual(normalizeCarriedSlots(['d','d','tool','e'],p.inventory,catalog,p.weapon),['d','a','b']);
 assert.deepEqual(normalizeCarriedSlots(undefined,{d:{ammo:1}},catalog,''),['d',null,null]);
});
test('replacing a slot does not add, remove or replenish owned inventory',()=>{
 const p=make();p.carriedSlots=['c','a','b'];
 assert.equal(equipCarriedItem(p,'d',catalog),false);
 assert.equal(assignCarriedSlot(p,3,'d',catalog),false);
 assert.equal(assignCarriedSlot(p,0,'tool',catalog),false);
 assert.equal(assignCarriedSlot(p,1,'c',catalog),true);
 assert.deepEqual(p.carriedSlots,['a','c','b']);
 assert.equal(assignCarriedSlot(p,1,'d',catalog),true);
 assert.deepEqual(p.carriedSlots,['a','d','b']);
 assert.equal(equipCarriedItem(p,'d',catalog),true);
 assert.deepEqual(p.inventory,make().inventory);
});
test('full slots keep loot in the bag and holster returns to a carried item only',()=>{
 const p=make();p.carriedSlots=['c','a','b'];p.reloadAt=6;
 assert.equal(pickCarriedItem(p,'d',catalog),false);
 assert.equal(p.weapon,'c');assert.equal(p.reloadAt,6);
 assert.equal(holsterCarriedItem(p,catalog),true);assert.equal(p.weapon,'');
 assert.equal(holsterCarriedItem(p,catalog),true);assert.equal(p.weapon,'c');
 p.carriedSlots=['a',null,'b'];
 assert.equal(pickCarriedItem(p,'d',catalog),true);assert.deepEqual(p.carriedSlots,['a','d','b']);
 p.holsteredWeapon='c';p.weapon='';
 assert.equal(holsterCarriedItem(p,catalog),true);assert.equal(p.weapon,'a');
 assert.equal(canSelectCarriedItem(p,'c',catalog),false);
});
