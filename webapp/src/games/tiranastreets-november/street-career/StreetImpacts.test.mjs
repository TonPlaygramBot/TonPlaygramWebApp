import test from 'node:test';
import assert from 'node:assert/strict';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {collideVehicle,movePlayer} from '../shared/engine.mjs';
import {breakawayLoss} from './StreetImpacts.mjs';
import {StreetWorld} from './spatialCore.mjs';
import {crashResponse,CrashSimulation} from './CrashSimulation.mjs';

const world=new StreetWorld(undefined,true,'solo');
const {impacts}=world;
const vehicle=(x,z,speed)=>({x,z,id:'localCar',driver:'local',model:'sedan',health:140,heading:0,speed,vx:0,vz:-speed});
function setup(car){
 const p={x:car.x,z:car.z,id:'local',carId:car.id,health:100,inputAt:0,input:{x:0,y:0}};
 const effects=[],state={elapsed:0,mode:'solo',players:{local:p},cars:[car],traffic:[],units:[]};
 const sim={state,player:p,damage:(npc,d)=>npc.health-=d,event(){},combat:{
  damageVehicle:(car,d)=>car.health-=d,emit:(_type,point,event)=>effects.push({point,...event})
 }};
 const solver=new CrashSimulation(sim);
 return {effects,p,state,step(dt){
   state.elapsed+=dt;
   movePlayer(state,p,dt,(...args)=>solver.impact(...args),impacts);
 }};
}
test('a mapped stop sign yields once in the real drive solver and retires walk and ray contact',()=>{
 const key='post:stop:node/6288191055';
 const {parts:[sign]}=impacts.targets.get(key);
 const x=39,z=36.45,y=groundHeight(x,z)+.95;
 const origin={x,y,z:z+.42},direction={x:0,y:0,z:-1};
 assert.equal(world.cast(origin,direction,.82).objectId,sign.id);
 assert.equal(world.clearance({x,y:y-.85,z},1.72,.18),false);
 const car=vehicle(x,z+2.42,19),{step,effects,p}=setup(car);
 step(1/30);
 assert.equal(impacts.down.get(key).kind,'sign');
 assert.ok(car.speed>15 && car.speed<19);
 assert.equal(world.cast(origin,direction,.82).kind,'air');
 assert.ok(world.clearance({x,y:y-.85,z},1.72,.18));
 assert.ok(car.health<140&&car.health>130);
 assert.equal(p.health,100);
 assert.equal(effects[0].panelScuffs[0].objectId,car.id);
 // Allow the centre to cross the former post after the front bumper has cleared it.
 for(let i=0;i<10;i++)step(1/60);
 assert.equal(effects.length,1);
 assert.equal(p.z,car.z);
 assert.ok(p.z<z && car.speed>14,JSON.stringify({z:p.z,speed:car.speed}));
 assert.ok(new StreetWorld([sign],false,'solo').impacts.down.size===0);
 assert.equal(new StreetWorld([],false,'royale-local-3d').impacts,undefined);
});
test('real mapped signal, wooden park bench and pedestrian bay break independently, rigid city geometry is untouched',()=>{
 for(const [key,x,z,kind] of [
   ['signal:node/12993787835',8.43,182.28,'signal'],
   ['bench:1524779368',175.9243,-63.94824,'bench'],
   ['foot-rail:1208147217:2589',46.535,44.75,'railing']
 ]){
   const car=vehicle(x,z+2.24,20);
   const hits=collideVehicle(car,impacts);
   assert.equal(hits.length,1,key);
   assert.equal(impacts.down.get(key)?.kind,kind,key);
   assert.equal(hits[0].id,key);
   const r=crashResponse(car,null,hits[0]);
   assert.ok(r.a.z< -12&&r.a.z> -20&&r.damageA>0);
   assert.ok(!collideVehicle(car,impacts).some(h=>h.id===key));
   if(kind!=='signal')assert.ok(collideVehicle({...car}).some(h=>h.id===key));
 }
 assert.equal(impacts.down.has('foot-rail:1208147217:2590'),false);
 for(const [key] of impacts.targets)assert.doesNotMatch(key,/^(bridge-rail|street-rail|trunk|bin):/);
});
test('one foot breaks the entire double sign. Parked, grazing and reversing-away contacts cannot knock it down',()=>{
 const [key,target]=[...impacts.targets].find(([,t])=>t.parts.length===2);
 const [pole,other]=target.parts;
 const car=vehicle(0,0,0),hit={x:0,z:.1,depth:.1};
 car.vx=22;
 for(const forward of [0,1,-10]){
   car.vz=-forward;
   assert.equal(impacts.release(car,pole,hit,1),false);
 }
 car.vz=-10;
 assert.equal(impacts.release(car,pole,hit,1),true);
 assert.ok(impacts.down.has(key));
 assert.equal(impacts.release(car,other,hit,1),false);
 assert.ok(!world.nearby(other.minX,other.minZ).includes(other));
 const r=crashResponse(car,null,hit);
 assert.equal(r.a.x,car.vx);
 assert.ok(r.a.z<0);
});
test('heavier vehicles retain more speed, rigid hits still stop a vehicle and tangent speed is conserved',()=>{
 for(const kind of ['sign','bench','railing','signal']){
   assert.equal(breakawayLoss(kind,1,1),null);
   assert.ok(breakawayLoss(kind,20,2)<breakawayLoss(kind,20,1));
 }
 const car=vehicle(0,0,22);car.vx=5;
 const hit=crashResponse(car,null,{kind:'building',x:0,z:1});
 assert.equal(hit.a.x,5);assert.ok(hit.a.z>=0);assert.ok(hit.damageA>50);
});
