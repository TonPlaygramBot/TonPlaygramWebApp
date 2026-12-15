import test from 'node:test';
import assert from 'node:assert/strict';
import {KART_LENGTH,kartBodyWidth} from '../../kartroyale/racingDimensions.mjs';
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

test('inbound runners clear angled vehicles without oscillating between the same two faces',t=>{
 const world=street(),goal={x:6,z:0};
 const fleet=[{model:'sedan'},{model:'kart',w:kartBodyWidth('apex'),d:KART_LENGTH},{collectionVehicle:'range'}];
 let routes=0,arrived=0,reversals=0,steps=0;
 for(const vehicle of fleet)for(const stride of [.35,.49,.74,.96])for(const side of [0,1]){
  for(const z of [-1.5,-1,-.5,0,.5,1,1.5])for(let i=0;i<24;i++){
   const actor={x:-6,y:0,z:0,side},cars=[{...vehicle,x:0,z,heading:i*Math.PI/24}];
   const runners=[actor];
   let previous;
   routes++;
   for(let tick=0;tick<64;tick++){
    const remaining=Math.hypot(goal.x-actor.x,actor.z);
    const q=travelToRing(world,actor,goal,Math.min(stride,remaining),tick*.15,runners,undefined,cars);
    const dx=q.x-actor.x,dz=q.z-actor.z;
    steps++;
    assert.ok(Math.hypot(dx,dz)<=stride+1e-6);
    assert.equal(vehicleBlocksStep(world,null,q,cars),false);
    // Use the same abrupt reversal threshold as the match's pivot cue.
    const heading=Math.atan2(dz,dx);
    if(previous!==undefined&&Math.cos(heading-previous)<-.53)reversals++;
    previous=heading;
    Object.assign(actor,q);
    if(Math.hypot(goal.x-actor.x,actor.z)<.4){arrived++;break;}
   }
  }
 }
 t.diagnostic(JSON.stringify({routes,arrived,reversals,steps}));
 assert.equal(arrived,routes);
 assert.equal(reversals,0);
});

test('a blocked vehicle edge yields to the open side, then resumes direct travel when the car leaves',()=>{
 const world=street(),actor={x:-1.45,y:0,z:0,side:0},goal={x:6,z:0};
 world.move=(q,dx,dz)=>{
  if(q.z+dz<0)return true;
  q.x+=dx;q.z+=dz;
  return false;
 };
 const cars=[{model:'sedan',x:0,z:0,heading:0}];
 const first=travelToRing(world,actor,goal,.45,0,[actor],undefined,cars);
 assert.ok(first.z>.4&&actor.wallRun);
 Object.assign(actor,first);
 cars[0].x=25;
 const next=travelToRing(world,actor,goal,.45,.15,[actor],undefined,cars);
 assert.ok(next.x>actor.x+.4&&next.z<actor.z);
 assert.equal(actor.wallRun,null);
});

test('a called Duo partner reaches Turi around a parked sedan without a repeated pivot',t=>{
 let arrivals=0,pivots=0,decisions=0;
 for(const z of [-1,-.5,0,.5,1])for(let i=0;i<24;i++){
  const world=street(),cars=[{model:'sedan',x:0,z,heading:i*Math.PI/24}];
  // Give the flat test street a blocked sightline through the car too.
  world.clear=(a,b)=>{
   const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.25));
   for(let j=0;j<=n;j++){
    const q={x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n,y:0};
    if(vehicleBlocksStep(world,null,q,cars))return false;
   }
   return true;
  };
  const sim={world,cars:()=>cars,state:{npcs:[],pickups:[]},
   player:{x:7,z:0,id:'local',health:100},body:{grounded:true,y:.08}};
  const match=new RoyaleMatch3D(sim,origin,{mode:'duo',zoneSeed:92,seatCount:3});
  const ally=match.ally;
  Object.assign(ally,{x:-6,y:0,z:0});
  Object.assign(match.bots[1],{x:-60,z:-30});
  assert.ok(match.cueAlly());
  for(let tick=0;tick<40;tick++){
   for(let f=0;f<3;f++)match.step(.05);
   decisions++;
   if(ally.royaleNavigation==='pivot')pivots++;
   assert.equal(vehicleBlocksStep(world,null,ally,cars),false);
   if(ally.goal?.wait&&Math.hypot(ally.x-sim.player.x,ally.z-sim.player.z)<5){
    arrivals++;
    break;
   }
  }
 }
 t.diagnostic(JSON.stringify({arrivals,pivots,decisions}));
 assert.equal(arrivals,120);
 assert.equal(pivots,0);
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
