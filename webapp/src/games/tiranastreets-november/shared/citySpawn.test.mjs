import assert from 'node:assert/strict';
import test from 'node:test';
import {collide,collideVehicle,createState,FREE_ROAM,WORLD} from './engine.mjs';
import {initPoliceDispatch,stationRoads} from './policeDispatch.mjs';
import {CITY_POPULATION} from './cityPopulation.mjs';
import {TrafficGrid,vehicleSeparation,vehicleSize} from './trafficSimulation.mjs';

test('station access keeps the nearest 40 eligible road starts in stable order',()=>{
  const roads=Array.from({length:160},(_,i)=>({
    id:i,a:[i%13-6,i%9-4],b:[20,0],w:i%3?6:5,walk:i%7===0,
  }));
  const station={x:1,z:-1};
  const distance=r=>Math.hypot(r.a[0]-station.x,r.a[1]-station.z);
  const expected=roads.filter(r=>!r.walk&&r.w>=6).sort((a,b)=>distance(a)-distance(b)).slice(0,40);
  assert.deepEqual(stationRoads(roads,station),expected);
  assert.deepEqual(stationRoads(roads.slice(0,3),station),[roads[2],roads[1]]);
});

test('the first clear station bay is retained and reserved for one unit',()=>{
  const state={traffic:[],cars:[],units:[],npcs:[]};
  const env={
    world:{
      roads:[{a:[0,0],b:[60,0],w:6}],
      buildings:[{id:'one',name:'Komisariat',p:[[-1,0],[1,0],[0,1]]}],
    },
    roadPoint:()=>({x:0,z:0}),collide:()=>false,clear:()=>true,
  };
  initPoliceDispatch(state,env);
  assert.deepEqual(state.units.map(u=>u.x),[18,42]);
  assert.equal(state.units.filter(u=>u.custodyCapable).length,1);
  const initial=structuredClone(state);
  initPoliceDispatch(state,env);
  assert.deepEqual(state,initial);
});

for(const [mode,count] of [['solo',1],['team',4]])test('clear citywide starts in '+mode,()=>{
  const members=Array.from({length:count},(_,i)=>({id:'p'+i}));
  const s=createState(members,FREE_ROAM.id,mode);
  const fleet=[...s.cars,...s.units,...s.traffic];
  const people=[...Object.values(s.players),...s.npcs.filter(n=>n.motion!=='drive')];
  const vehicles=new TrafficGrid(fleet),walkers=new TrafficGrid(people);
  assert.equal(new Set(fleet.map(v=>v.id)).size,fleet.length);
  assert.equal(s.units.filter(v=>v.stationId).length,s.policeStations.length*2);
  assert.equal(s.traffic.filter(v=>v.model==='tirana-bus').length,CITY_POPULATION.buses);
  assert.equal(s.npcs.filter(n=>n.id.startsWith('citizen-')).length,CITY_POPULATION.pedestrians);
  assert.equal(s.pickups.length,CITY_POPULATION.weapons+CITY_POPULATION.ammoCaches);
  const services=fleet.filter(v=>v.id.startsWith('service-'));
  assert.equal(services.length,3);
  for(const car of services){
    assert.notEqual(car.node,car.next);
    assert.ok(WORLD.graph.edges.some(([a,b],index)=>{
      const direction=WORLD.graph.directions[index];
      return (direction!==-1&&a===car.node&&b===car.next)||(direction!==1&&b===car.node&&a===car.next);
    }),car.id);
  }
  for(const car of fleet){
    assert.deepEqual(collideVehicle({...car}),[],car.id);
    for(const other of vehicles.near(car.x,car.z,24)){
      if(car.id<other.id)assert.equal(vehicleSeparation(car,other),null,car.id+' and '+other.id);
    }
    const {width,length}=vehicleSize(car),c=Math.cos(car.heading),t=Math.sin(car.heading);
    for(const person of walkers.near(car.x,car.z,12)){
      const x=person.x-car.x,z=person.z-car.z;
      assert.ok(Math.abs(x*c-z*t)>=width/2+.4||Math.abs(x*t+z*c)>=length/2+.4,car.id+' and '+person.id);
    }
  }
  for(const p of people){
    assert.ok(!collide({...p},.4),p.id);
    for(const other of walkers.near(p.x,p.z,1)){
      if(p.id<other.id)assert.ok(Math.hypot(p.x-other.x,p.z-other.z)>=.8,p.id+' and '+other.id);
    }
  }
  for(const p of s.pickups)assert.ok(!collide({...p},.4),p.id);
});
