import test from 'node:test';
import assert from 'node:assert/strict';
import {pedestrianIntent,rememberPedestrianThreat} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';

const path=[{x:-8,z:0},{x:8,z:0}];
const world={roads:[]};
const makeNpc=(extra={})=>({id:'fixture',kind:'civilian',x:0,z:0,path:path.map(p=>({...p})),pathIndex:0,health:100,panicUntil:0,...extra});
const threat={x:-4,z:0};
const step=(n,t,cars=[])=>pedestrianIntent(n,{elapsed:t,players:{}},cars,[],world,[],[],()=>false);

test('civilian starts still, moves along the existing path, recovers, then walks',()=>{
  const n=makeNpc();
  rememberPedestrianThreat(n,threat,1,2);
  assert.deepEqual(step(n,1),{goal:n,speed:0,anim:'idle'});
  assert.equal(n.behavior,'startled');
  const avoiding=step(n,1.2);
  assert.equal(n.behavior,'flee');
  assert.equal(avoiding.anim,'run');
  assert.equal(avoiding.goal.x,8);
  assert.deepEqual([n.x,n.z],[0,0]);
  assert.deepEqual(step(n,3),{goal:n,speed:0,anim:'idle'});
  assert.equal(n.behavior,'recover');
  assert.equal(step(n,3.7).anim,'walk');
  assert.equal(n.behavior,'walk');
  assert.deepEqual(n.path,path);
});

test('a refreshed incident continues avoidance instead of restarting startle',()=>{
  const n=makeNpc();
  rememberPedestrianThreat(n,threat,1,1);
  step(n,1);
  step(n,1.2);
  step(n,2);
  assert.equal(n.behavior,'recover');
  rememberPedestrianThreat(n,threat,2.2,1);
  assert.equal(step(n,2.2).anim,'run');
  assert.equal(n.behavior,'flee');
  assert.equal(step(n,3.2).speed,0);
});

test('reaction is per instance and excludes other actors and cyclists',()=>{
  const a=makeNpc(),b=makeNpc(),bike=makeNpc({motion:'cycle'}),officer=makeNpc({kind:'police'});
  rememberPedestrianThreat(a,threat,1,1);
  rememberPedestrianThreat(bike,threat,1,1);
  rememberPedestrianThreat(officer,threat,1,1);
  step(a,1);
  assert.equal(a.behavior,'startled');
  assert.equal(step(b,1).anim,'walk');
  assert.equal(step(bike,1).anim,'ride');
  assert.equal(bike.behavior,'flee');
  assert.equal(step(officer,1).anim,'walk');
  assert.equal(officer.behavior,'walk');
});

test('cafe guests finish recovery and return to their ambient rest',()=>{
  const n=makeNpc({role:'cafe-guest'});
  rememberPedestrianThreat(n,threat,1,1);
  step(n,1);
  assert.equal(step(n,1.2).anim,'run');
  assert.equal(step(n,2).anim,'idle');
  assert.equal(n.behavior,'recover');
  assert.equal(step(n,3).anim,'idle');
  assert.equal(n.behavior,'rest');
});
test('avoiding pedestrians still yield to intersecting traffic',()=>{
  const n=makeNpc();
  const car={id:'near-car',x:.4,z:-9,heading:0,vx:0,vz:30,w:2,d:4,driver:'fixture'};
  rememberPedestrianThreat(n,threat,1,2);
  step(n,1,[car]);
  assert.equal(step(n,1.2,[car]).speed,0);
  assert.equal(n.behavior,'yield');
  assert.equal(step(n,1.25,[]).anim,'run');
});
