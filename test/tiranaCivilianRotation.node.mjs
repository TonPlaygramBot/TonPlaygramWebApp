import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NEUTRAL_DETAIL_PROFILES as profiles,NeutralDetailReservation as Slot,selectVisitingCivilian as select,rememberMountedCivilian as mounted} from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';

test('one pinned civilian per high visit, full rotation without a save or additional actors',t=>{
 const storage=new Map();
 const previous=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
  getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)
 }});
 t.after(()=>{if(previous)Object.defineProperty(globalThis,'sessionStorage',previous);else delete globalThis.sessionStorage;});
 const identities=new Set();
 for(let i=0;i<profiles.length;i++){
   const slot=new Slot();
   assert.equal(select(slot,false,2),null);
   assert.equal(select(slot,true,undefined),null);
   const p=select(slot,true,2);
   assert.equal(select(slot,true,99),p);
   assert.equal(p,profiles[(i+2)%profiles.length]);
   identities.add(p.identity);
   mounted(slot);
   assert.equal(storage.size,1);
   const preferred=new Slot();
   preferred.setPreferred(profiles[1].identity);
   assert.equal(select(preferred,true,2),profiles[1]);
   mounted(preferred);
 }
 assert.equal(identities.size,15);
 assert.equal(select(new Slot(),true,2),profiles[2]);
});
