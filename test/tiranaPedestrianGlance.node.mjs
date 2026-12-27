import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Bone} from '../webapp/node_modules/three/build/three.module.js';
import {PedestrianGlance} from '../webapp/src/games/tiranastreets-november/street-career/pedestrianGlance.ts';
import {NeutralDetailReservation,rememberMountedCivilian,NEUTRAL_DETAIL_PROFILES as profiles} from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
import {VERIFIED_AUTO_IDENTITY as reference} from '../webapp/src/games/tiranastreets-november/street-career/autoNeutralHostPolicy.mjs';

test('Auto changes only after mounting and never exceeds its original reference',t=>{
 const storage = new Map();
 const previous=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
  getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)
 }});
 t.after(()=>{if(previous)Object.defineProperty(globalThis,'sessionStorage',previous);else delete globalThis.sessionStorage;});
 const first=new NeutralDetailReservation();
 assert.equal(first.automaticIdentity(reference),reference);
 first.setPreferred(reference);
 const cap=first.selectProfile(true,2);
 assert.equal(new NeutralDetailReservation().automaticIdentity(reference),reference);
 rememberMountedCivilian(first,true);
 const second=new NeutralDetailReservation(), next=second.automaticIdentity(reference);
 assert.notEqual(next,reference);
 second.setPreferred(next);
 const p=second.selectProfile(true,2);
 assert.ok(p.decodedMipMiB<=cap.decodedMipMiB);
 for(const k of ['triangles','draws','bytes'])assert.ok(p.receipt[k]<=cap.receipt[k]);
 rememberMountedCivilian(second,true);
 const third=new NeutralDetailReservation();
 assert.equal(third.automaticIdentity(reference),reference);
 third.setPreferred(profiles[0].identity);
 assert.equal(third.automaticIdentity(reference),profiles[0].identity);
});

test('a passerby glances once, releases the mixer pose and ignores passers behind or reduced motion',()=>{
 for(const step of [1/30,1/60,1/120]) {
  const head=new Bone();
  head.rotation.x=.12;
  const original=head.quaternion.clone(), gaze=new PedestrianGlance(head,3);
  function sample(x,z,dt=step,reset=false,enabled=true) {
   gaze.restore();
   assert.ok(head.quaternion.equals(original));
   gaze.sample(x,z,0,dt,reset,enabled);
   return head.quaternion.angleTo(original);
  }
  assert.ok(sample(2,-2)<1e-6);
  for(let i=0;i<.3/step;i++)sample(2,2);
  const yaw=sample(2,2,0);
  assert.ok(yaw>.29&&yaw<.34);
  for(let i=0;i<3/step;i++)sample(2,2);
  assert.ok(sample(2,2)<1e-6);
  sample(0,8);
  assert.ok(sample(-2,2)>.01);
  assert.ok(head.quaternion.y<0);
  assert.ok(sample(2,2,step,false,false)<1e-6);
  assert.ok(sample(2,2,step,true)<1e-6);
 }
});

test('crossing gaze tracks traffic ahead of the player and eases back on a clear sample',()=>{
 for(const hz of [15,30,60,120]){
  const head=new Bone(), glance=new PedestrianGlance(head,11);
  const sample=(yaw,dt=1/hz,enabled=true)=>{
   glance.restore();
   glance.sample(2,1,0,dt,false,enabled,yaw);
   return head.rotation.y;
  };
  for(let i=0;i<hz;i++)sample(-.43);
  const held=sample(0,0);
  assert.ok(Math.abs(held+.43)<.00001);
  assert.equal(sample(.46,0),held);
  for(let i=0;i<hz;i++)sample(0);
  assert.ok(Math.abs(head.rotation.y)<.002);
  assert.equal(sample(.46,1/hz,false),0);
  assert.ok(sample(undefined)>0);
 }
});
