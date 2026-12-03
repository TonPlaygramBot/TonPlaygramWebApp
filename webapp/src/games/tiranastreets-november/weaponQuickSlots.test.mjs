import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanWeaponPins,quickWeaponSlots,toggleWeaponPin,loadWeaponPins,saveWeaponPins,WEAPON_QUICK_PREFS} from './weaponQuickSlots.mjs';
const owned=['','a','b','c','d','e','f'].map(id=>({id,category:'sidearm'}));

test('four quick slots only use items in the carried inventory and show an outside selection',()=>{
 assert.deepEqual(quickWeaponSlots(owned,'f',['missing','b','e','e']).map(s=>s.id),['b','e','a','f']);
 assert.deepEqual(quickWeaponSlots(owned,'not-owned',['missing']).map(s=>s.id),['a','b','c','d']);
 assert.equal(owned.length,7);
});
test('choosing another shown slot does not shuffle the rail',()=>{
 assert.deepEqual(quickWeaponSlots(owned,'a',['d','b']).map(s=>s.id),quickWeaponSlots(owned,'d',['d','b']).map(s=>s.id));
});
test('pin preference is bounded and malformed storage never disables inventory',()=>{
 assert.deepEqual(cleanWeaponPins(['a','a',null,'__proto__','<bad>','b','c','d','e']),['a','__proto__','b','c']);
 assert.deepEqual(toggleWeaponPin(['a','b','c','d'],'f'),['a','b','c','d']);
 assert.deepEqual(toggleWeaponPin(['a','b'],'a'),['b']);
 const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 const store=new Map();
 try{
   Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)}});
   saveWeaponPins(['b','c','c','f','a','too-many']);
   assert.deepEqual(loadWeaponPins(),['b','c','f','a']);
   store.set(WEAPON_QUICK_PREFS,'invalid');
   assert.deepEqual(loadWeaponPins(),[]);
   Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('storage blocked');}});
   assert.doesNotThrow(()=>saveWeaponPins(['a']));
   assert.deepEqual(loadWeaponPins(),[]);
 }finally{
   if(old)Object.defineProperty(globalThis,'localStorage',old);
   else delete globalThis.localStorage;
 }
});
