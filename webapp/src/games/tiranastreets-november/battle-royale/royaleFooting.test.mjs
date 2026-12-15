import test from 'node:test';
import assert from 'node:assert/strict';
import {entrantStep,vehicleBlocksStep} from './royaleFooting.mjs';
import {travelToRing} from './royaleTravel.mjs';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';

const street=()=>({
 surface:()=>0,clearance:()=>true,clear:()=>true,
 move(q,dx,dz){q.x+=dx;q.z+=dz;return false;}
});
const origin={x:0,y:0,z:0};

test('a burst follows descending treads without hovering or stepping across a missing floor',()=>{
 const world=street(),actor={...origin,y:1};
 world.surface=x=>1-Math.round(x/.3)*.18;
 const next=entrantStep(world,actor,0,1.2);
 assert.ok(Math.abs(next.y-.28)<1e-6);
 assert.ok(Math.abs(next.x-1.2)<1e-6);
 for(const bad of [-2,NaN,.4]){
  world.surface=x=>x>.4&&x<.8?bad:1;
  assert.equal(entrantStep(world,actor,0,1.2),actor);
 }
 world.surface=()=>.87;
 world.clearance=q=>q.y>.9;
 assert.equal(entrantStep(world,actor,0,.3),actor);
 assert.deepEqual(actor,{x:0,y:1,z:0});
});

test('a kart blocks a stride between clear endpoints, but never a walkway above it',()=>{
 const world=street(),kart={x:.6,z:0,w:.42,d:1.9,heading:0};
 assert.equal(entrantStep(world,origin,0,1.2,[kart]),origin);
 world.surface=(_x,_z,below)=>below===-Infinity?0:4;
 assert.ok(entrantStep(world,{...origin,y:4},0,1.2,[kart]).x>1);
});

test('a car changing direction between decisions blocks its long side and allows an overlapping runner to exit',()=>{
 const world=street(),car={x:2.5,z:0,heading:0,model:'sedan'};
 assert.ok(entrantStep(world,origin,0,.5,[car]).x>0);
 car.heading=Math.PI/2;
 assert.equal(entrantStep(world,origin,0,.5,[car]),origin);
 assert.ok(entrantStep(world,origin,Math.PI,.5,[car]).x<0);
});

test('returning entrants round parked vehicles on either side and resume the trip',()=>{
 const world=street(),car={x:4,z:0,w:1.5,d:3,heading:0},goal={x:8,z:0};
 for(const side of [0,1]){
  const actor={...origin,side};
  let widest=0;
  for(let tick=0;tick<35&&Math.hypot(actor.x-8,actor.z)>.4;tick++){
   const next=travelToRing(world,actor,goal,.45,tick*.15,[actor],undefined,[car]);
   assert.equal(vehicleBlocksStep(world,null,next,[car]),false);
   assert.ok(Math.hypot(next.x-actor.x,next.z-actor.z)<=.45001);
   Object.assign(actor,next);
   widest=Math.max(widest,actor.z*(side?1:-1));
  }
  assert.ok(widest>1.8);
  assert.ok(Math.hypot(actor.x-8,actor.z)<.41);
 }
});

test('Solo and Duo avoid occupied starting places, and refresh the fleet during play',()=>{
 for(const mode of ['solo','duo']){
  const sim={world:street(),state:{npcs:[],pickups:[]},player:{...origin,id:'local',health:100},body:{grounded:true,y:0},cars:()=>[]};
  const create=()=>new RoyaleMatch3D(sim,origin,{mode,seatCount:3,zoneSeed:15});
  const old=create().bots[0],car={x:old.x,z:old.z,w:2,d:4,heading:1};
  sim.cars=()=>[car];
  const match=create(),first=match.bots[0];
  assert.equal(vehicleBlocksStep(sim.world,null,first,[car]),false);
  assert.ok(Math.hypot(first.x-old.x,first.z-old.z)>1);
  if(mode==='duo')assert.equal(first,match.ally);
  // First solo opening destination lies six metres east of this spawn.
  if(mode==='solo'){
   Object.assign(car,{x:first.x+1.8,z:first.z,heading:0});
   for(let i=0;i<30;i++){
    match.step(.05);
    assert.equal(vehicleBlocksStep(sim.world,null,first,[car]),false);
   }
  }
 }
});
