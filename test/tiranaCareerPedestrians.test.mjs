import assert from 'node:assert/strict';
import test from 'node:test';
import {createState,FREE_ROAM,stepState} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {updateCityLife} from '../webapp/src/games/tiranastreets-november/shared/cityLife.mjs';
import {pedestrianIntent,rememberCafePlace,rememberPedestrianThreat} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';
import {onCarriageway} from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('all five actual café pairs can leave, wait and rejoin their conversation without stepping into traffic',()=>{
  const state=createState([{id:'local',name:'Player'}],FREE_ROAM.id,'solo');
  const guests=state.npcs.filter(n=>n.role==='cafe-guest');
  assert.equal(guests.length,10);
  // Keep the real actors, sidewalks, city collision and fixed-step loop.
  // Isolate each pair from unrelated traffic for a reproducible round trip.
  const homes=guests.map(({x,z,heading})=>({x,z,heading}));
  Object.assign(state,{phase:'active',elapsed:1,npcs:guests,cars:[],traffic:[],units:[]});
  Object.assign(state.players.local,{x:homes[0].x+1,z:homes[0].z+9});
  const peak=guests.map(()=>0),seen=guests.map(()=>new Set());
  for(const n of guests){
    rememberPedestrianThreat(n,{x:n.x-Math.sin(n.heading),z:n.z-Math.cos(n.heading)},1,3);
  }
  for(let i=0;i<360;i++){
    stepState(state,1/30);
    guests.forEach((n,j)=>{
      peak[j]=Math.max(peak[j],distance(n,homes[j]));
      seen[j].add(n.behavior);
      assert.equal(onCarriageway(n.x,n.z,.3),false,n.id);
      if(n.anim==='run')assert.ok(n.speed>.01,n.id);
    });
  }
  guests.forEach((n,j)=>{
    assert.ok(peak[j]>2.5&&peak[j]<=5.1,n.id);
    assert.deepEqual([...seen[j]],['flee','wait','return','chat'],n.id);
    assert.ok(distance(n,homes[j])<=.08,n.id);
    assert.ok(Math.cos(n.heading-homes[j].heading)>.99,n.id);
    assert.equal(n.fleeMemory,undefined);
  });
});

test('blocked paths, expired memory, an occupied place and crossing traffic all interrupt a guest',()=>{
  const n={id:'guest',kind:'civilian',role:'cafe-guest',motion:'idle',x:0,z:0,
    heading:.36,health:100,path:[{x:0,z:0},{x:.01,z:0}],pathIndex:1};
  const intent=(elapsed,people=[],cars=[])=>pedestrianIntent(n,{elapsed,players:{}},cars,people,{roads:[]});
  const path={walk:true,a:[-8,0],b:[8,0]};
  rememberCafePlace(n,path,(_,p)=>p.x<0);
  rememberPedestrianThreat(n,{x:-2,z:0},0,6);
  assert.equal(intent(1).speed,0,'a wall blocks the only exit away from the incident');
  rememberPedestrianThreat(n,{x:1,z:0},1,5);
  assert.equal(intent(2).goal.x,-5);
  n.x=-1.2;
  assert.equal(intent(4.1).speed,0,'no return during the remaining cooldown');
  assert.equal(n.fleeMemory,undefined);
  assert.equal(intent(6.1,[{id:'visitor',x:0,z:0,health:100}]).speed,0);
  const car={x:0,z:-4,vx:0,vz:6,w:2,d:4,heading:0,npcDriver:true};
  assert.equal(intent(6.2,[],[car]).speed,0);
  assert.equal(n.behavior,'yield');
  assert.equal(intent(6.3).speed,0);
  assert.equal(intent(6.6).anim,'walk');
  n.x=-.03;
  assert.equal(intent(8).glance,.36);
  assert.equal(n.behavior,'chat');
});

test('a resting pedestrian yields beside a parked car without being pushed into it or through a wall',()=>{
  for(const hz of [30,60,120])for(const heading of [0,Math.PI/3,Math.PI/2]){
    const car={id:'car',x:0,z:0,speed:0,heading,w:2,d:4};
    const cos=Math.cos(heading),sin=Math.sin(heading);
    const pos=d=>({x:d*cos,z:-d*sin});
    const n={...pos(1.53),id:'walker',kind:'civilian',health:100,motion:'walk',
      restUntil:10,path:[pos(-5),pos(5)],pathIndex:1,panicUntil:0};
    const visitor={...pos(1.9),id:'visitor',health:100,finished:true};
    const state={mode:'solo',units:[],cars:[car],traffic:[],elapsed:0,difficulty:'normal',
      effects:[],npcs:[n],policeVersion:1,dispatchQueue:{},players:{visitor}};
    const env={collide(){},world:{roads:[]},clear:(a,b)=>b.x*sin+b.z*cos<=1e-8};
    for(let i=0;i<hz;i++){
      const before={x:n.x,z:n.z};
      state.elapsed+=1/hz;
      updateCityLife(state,1/hz,env,FREE_ROAM);
      assert.ok(distance(n,before)<=1.8/hz+1e-8);
      assert.ok(n.x*cos-n.z*sin>=1.5-1e-8);
      assert.ok(n.x*sin+n.z*cos<=1e-8);
    }
    assert.ok(distance(n,visitor)>.76);
  }
});
