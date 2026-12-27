import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pedestrianIntent} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';
import {sweptVehicleConflict, vehicleEntryTime} from '../webapp/src/games/tiranastreets-november/shared/trafficAwareness.mjs';

const walker=(x,z)=>({id:'walk',kind:'civilian',health:100,motion:'walk',x,z,
  path:[{x:-8,z},{x:8,z}],pathIndex:1});
const car={x:0,z:0,heading:0,speed:0,w:2,d:4,npcDriver:true};
function intent(n,vehicles,elapsed=1,mode='solo',size){
  return pedestrianIntent(n,{players:{},elapsed,mode},vehicles,[n],{roads:[]},[],[],undefined,size);
}
test('already crossing in front of a waiting driver, continue past the soft margin and clear the lane',()=>{
 for(const hz of [15,30,60,120]){
   const n=walker(-1.2,-2.58);
   assert.equal(sweptVehicleConflict(car,n,{x:1,z:0},1.6,2.8),true,'ordinary collision keeps its margin');
   for(let tick=0;tick<hz*3;tick++){
     const step=intent(n,[car],tick/hz);
     assert.equal(step.anim,'walk');
     n.x+=step.speed/hz;
   }
   assert.ok(n.x>1.7);
 }
 assert.equal(intent(walker(-1.2,-2.58),[car],1,'network').speed,0);
 assert.equal(intent(walker(-1.2,-2.34),[car]).speed,0);
 assert.equal(intent(walker(-1.2,-2.58),[{...car,vz:-.3}]).speed,0);
 assert.equal(intent(walker(-1.2,-2.58),[car],1,'solo',()=>({width:2.4,length:5})).speed,0);
});
test('walkers only leave stopped buffers parallel or away, with a full body radius of clearance',()=>{
 for(const heading of [0,.67,Math.PI/2,Math.PI]){
   const side={x:Math.cos(heading),z:-Math.sin(heading)};
   const c={...car,heading},n={x:1.5*side.x,z:1.5*side.z};
   assert.equal(vehicleEntryTime(c,n,side,1.6,2.8,1,true),Infinity);
   assert.equal(vehicleEntryTime(c,n,{x:-side.x,z:-side.z},1.6,2.8,1,true),0);
   assert.equal(vehicleEntryTime(c,n,{x:0,z:0},1.6,2.8,1,true),0);
 }
});
test('a walker attends to the first actual crossing independent of grid order and still waits for the second car',()=>{
 const early={...car,z:-5,vz:5}, late={...car,z:7,vz:-3};
 for(const vehicles of [[early,late],[late,early]]){
   const n=walker(-1.7,0);
   const first=intent(n,vehicles);
   assert.equal(first.speed,0);
   assert.ok(first.glance>-Math.PI/2);
   assert.ok(intent(n,[late],1.1).glance<-Math.PI/2);
   assert.equal(intent(n,[],1.2).speed,0);
   assert.ok(intent(n,[],1.36).speed>0);
 }
});
