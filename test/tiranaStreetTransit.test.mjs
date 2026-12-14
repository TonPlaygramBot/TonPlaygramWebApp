import test from 'node:test';
import assert from 'node:assert/strict';
import {busVisit,greetingIntent,noticeBusArrival,placeGreeter,transitStarts} from '../webapp/src/games/tiranastreets-november/shared/streetTransit.mjs';

const edge={len:80,w:10},point=(_,t)=>({x:0,z:-80*t});
const stop={id:'market',x:5,z:-44,yaw:-Math.PI/2};
const makeBus=()=>({id:'urban',npcDriver:true,x:0,z:-22,heading:0,speed:2,stopTarget:stop});
const path={a:[5,-22],b:[5,-68],walk:true};
const visible=()=>true;

test('only a legal curb with room for both the starting vehicle and its arrival can be scheduled',()=>{
  const starts=transitStarts([edge,edge],point,[stop],visible);
  assert.equal(starts.length,1);
  assert.equal(starts[0].berth.z,-36.5);
  for(const free of [p=>p.z<-30,p=>p.z>-30]){
    assert.deepEqual(transitStarts([edge],point,[stop],free),[]);
  }
  for(const changes of [{x:-5},{yaw:0},{z:-81},{z:-11}]){
    assert.deepEqual(transitStarts([edge],point,[{...stop,...changes}],visible),[]);
  }
});

test('the parked driver checks the curb and starts closing before the simulated departure',()=>{
  const bus=makeBus();
  assert.equal(busVisit(bus,3),'approach');
  Object.assign(bus,{speed:0,stopTarget:null,doorsUntil:9});
  assert.equal(busVisit(bus,4.1),'opening');
  assert.equal(busVisit(bus,5),'open');
  assert.equal(busVisit(bus,8.5),'closing');
  assert.equal(busVisit(bus,9),'route');
  assert.equal(busVisit({...bus,speed:2},5),'route');
  for(const status of [{driver:'local'},{npcDriver:false},{burning:true},{destroyed:true}]){
    assert.equal(busVisit({...bus,...status},6),'off');
  }
});

test('a walker never waits across an obstacle or on a bridge and abandons an interrupted visit',()=>{
  const bus=makeBus();
  for(const obstacle of [{bridge:true},{walk:false}]){
    assert.equal(placeGreeter({},bus,[{...path,...obstacle}],visible),false);
  }
  assert.equal(placeGreeter({},bus,[path],()=>false),false);
  for(const change of [{destroyed:true},{driver:'player'},{stopTarget:null},{x:70}]){
    const n={};
    assert.ok(placeGreeter(n,bus,[path],visible));
    assert.equal(greetingIntent(n,1,[bus],visible).speed,0);
    assert.equal(n.behavior,'await-bus');
    assert.equal(greetingIntent(n,2,[{...bus,...change}],visible),undefined);
    assert.equal(greetingIntent(n,3,[bus],visible),undefined);
  }
});

for(const hz of [30,60])test('halt, gesture, pause and resume walking at '+hz+' Hz',()=>{
  const bus=makeBus(),n={};
  assert.ok(placeGreeter(n,bus,[path],visible));
  Object.assign(bus,{speed:0,doorsUntil:7,stopTarget:null});
  for(let i=0;i<100;i++)assert.equal(greetingIntent(n,2,[bus],visible).speed,0);
  for(let i=0;i<1.9*hz;i++){
    assert.ok(Number.isFinite(greetingIntent(n,2+i/hz,[bus],visible).glance));
    assert.equal(n.behavior,'greet-bus');
  }
  assert.equal(greetingIntent(n,4,[bus],visible),undefined);
});

test('live November Career runs both mapped calls and sends both walkers back to their own pavement',async()=>{
  const {createState,stepState}=await import('../webapp/src/games/tiranastreets-november/shared/engine.mjs');
  const {onCarriageway}=await import('../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs');
  const {CITY_POPULATION}=await import('../webapp/src/games/tiranastreets-november/shared/cityPopulation.mjs');
  const state=createState([{id:'local',name:'You'}],'free-roam');
  const buses=state.traffic.filter(n=>n.stopTarget);
  assert.deepEqual(buses.map(b=>b.stopTarget.name).sort(),['9 Katëshet','Pazari i Ri']);
  assert.equal(state.traffic.filter(b=>b.model==='tirana-bus').length,CITY_POPULATION.buses);
  assert.equal(state.npcs.filter(n=>/^citizen-/.test(n.id)).length,CITY_POPULATION.pedestrians);
  Object.assign(state.players.local,{x:320,z:-187});
  // Keep both real street segments and the traffic / people at those calls.
  const local=n=>buses.some(b=>Math.hypot(n.x-b.x,n.z-b.z)<65);
  state.traffic=state.traffic.filter(local);state.npcs=state.npcs.filter(local);
  for(let i=0;i<20;i++)stepState(state,.05);
  const people=state.npcs.filter(n=>n.behavior==='await-bus');
  assert.equal(people.length,2);
  assert.ok(people.every(n=>!onCarriageway(n.x,n.z,.35)));
  for(let i=0;i<115;i++)stepState(state,.05);
  assert.ok(people.every(n=>n.behavior==='greet-bus'&&!n.speed));
  assert.ok(buses.every(bus=>busVisit(bus,state.elapsed)==='open'&&!bus.speed));
  for(let i=0;i<100;i++)stepState(state,.05);
  assert.ok(people.every(n=>n.behavior==='walk'&&n.speed>.2));
  assert.ok(buses.every(bus=>!bus.doorsUntil&&bus.speed>.1));
});

test('later arrivals invite one walker on the right curb, with no teleport or change of route',()=>{
  const bus=makeBus(),n={kind:'civilian',health:100,x:5,z:-42,motion:'walk',path:[{x:5,z:-38},{x:5,z:-58}]};
  const a={...n,x:2},b={...n,z:-41},c={...n,z:-43,motion:'cycle'},d={...n,z:-44,x:4};
  const snapshot=structuredClone(n);
  noticeBusArrival(bus,120,[a,b,c,d,n],p=>p!==d);
  assert.deepEqual(n,snapshot);
  for(const ignored of [a,b,c,d])assert.equal(greetingIntent(ignored,121,[bus],visible),undefined);
  assert.equal(greetingIntent(n,121,[bus],visible).speed,0);
  assert.equal(greetingIntent(n,122,[bus],()=>false),undefined);
  assert.equal(greetingIntent(n,123,[bus],visible),undefined);
});
