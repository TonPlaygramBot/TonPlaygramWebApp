import test from 'node:test';
import assert from 'node:assert/strict';
import {pedestrianIntent,rememberPedestrianThreat} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';

import {placeCafeConversation,cafeNod} from '../webapp/src/games/tiranastreets-november/shared/cafeConversations.mjs';
import {plainCivilianIdle} from '../webapp/src/games/tiranastreets-november/street-career/ambientIdle.mjs';

const path=[{x:-8,z:0},{x:8,z:0}];
const world={roads:[]};
const makeNpc=(extra={})=>({id:'fixture',kind:'civilian',x:0,z:0,path:path.map(p=>({...p})),pathIndex:0,health:100,panicUntil:0,...extra});
const threat={x:-4,z:0};
const step=(n,t,cars=[],geometry=world,canPass=()=>false)=>pedestrianIntent(n,{elapsed:t,players:{}},cars,[],geometry,[],[],canPass);
const strip={a:[0,0],b:[20,0],w:3,walk:true};
const pair=placeCafeConversation(strip,.5,0,()=>true);
const cafeFromSpawn=(j=0)=>({
  ...makeNpc(),...pair[j],role:'cafe-guest',motion:'idle',cafePair:0,cafeReply:j===1,
  path:[{x:pair[j].x,z:pair[j].z},{x:pair[j].x+.01,z:pair[j].z}],pathIndex:1,
});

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

test('the real placed café pair does not run in place if it has no navigable strip',()=>{
  for(const j of [0,1]){
    const n=cafeFromSpawn(j);
    const before=n.path.map(p=>({...p}));
    rememberPedestrianThreat(n,threat,.25,1);
    n.anim=step(n,.25).anim;
    assert.equal(n.behavior,'startled');
    if(j===0)assert.ok(cafeNod(n,.25)>.10,'regression witness: this frame normally nods');
    assert.equal(plainCivilianIdle(n,.25),false);
    n.anim=step(n,.5).anim;
    assert.equal(n.behavior,'shelter');
    assert.equal(n.anim,'idle');
    assert.equal(plainCivilianIdle(n,.5),false);
    assert.deepEqual(n.path,before);
    n.anim=step(n,1.25).anim;
    assert.equal(n.behavior,'recover');
    assert.equal(plainCivilianIdle(n,1.25),false);
    n.anim=step(n,2).anim;
    assert.equal(n.behavior,'rest');
    assert.equal(plainCivilianIdle(n,2),true);
  }
});

test('a real café guest leaves on the containing strip, not through nearby disconnected geometry',()=>{
  const n=cafeFromSpawn();
  const continuation={a:[20,0],b:[28,0],walk:true,w:3};
  const unrelated={a:[0,3],b:[30,3],walk:true,w:3};
  const geometry={roads:[unrelated,strip,continuation]};
  rememberPedestrianThreat(n,{x:2,z:0},1,3);
  step(n,1,[],geometry,()=>true);
  const escaping=step(n,1.2,[],geometry,()=>true);
  assert.equal(escaping.anim,'run');
  assert.deepEqual(escaping.goal,{x:20,z:0});
  Object.assign(n,escaping.goal);
  assert.deepEqual(step(n,1.4,[],geometry,()=>true).goal,{x:28,z:0});
  const blocked=cafeFromSpawn();
  rememberPedestrianThreat(blocked,threat,1,3);
  step(blocked,1,[],geometry,()=>false);
  assert.equal(step(blocked,1.2,[],geometry,()=>false).speed,0);
  assert.equal(blocked.behavior,'shelter');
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
