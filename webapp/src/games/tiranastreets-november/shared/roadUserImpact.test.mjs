import assert from 'node:assert/strict';
import test from 'node:test';
import {vehicleRoadUserImpact,roadUserImpactPose,applyRoadUserContact} from './roadUserImpact.mjs';
import {applyVehicleIncursion} from './trafficSimulation.mjs';
const from={x:0,z:3};
const shape={width:2,length:4};
const car={id:'car',x:0,z:1,vx:0,vz:-20,speed:20,heading:0,model:'sedan'};
const p={id:'ped',kind:'civilian',x:.40,z:-.8,health:100,motion:'walk',heading:Math.PI/2,speed:0};
test('fast swept contact catches a crossing; off-side, elevated or moving-away targets are excluded',()=>{
 const hit=vehicleRoadUserImpact(car,from,p,shape,.1,0);
 assert.equal(hit.kind,'pedestrian');assert.equal(hit.strong,true);
 assert.equal(vehicleRoadUserImpact(car,from,{...p,x:4},shape,.1,0),null);
 assert.equal(vehicleRoadUserImpact(car,from,{...p,y:4},shape,.1,0),null);
 assert.equal(vehicleRoadUserImpact({...car,z:5},from,p,shape,.1,0),null);
});
test('a slow brush produces a short pose without injury; strong falls have bounded recovery',()=>{
 const ped={...p,z:.8};
 const light=vehicleRoadUserImpact({...car,z:2.8},from,ped,shape,.25,2);
 assert.equal(light.strong,false);assert.equal(light.damage,0);
 const big=vehicleRoadUserImpact(car,from,{...p,motion:'cycle'},shape,.1,3);
 assert.equal(big.kind,'cycle');assert.ok(big.duration>light.duration);
 assert.equal(roadUserImpactPose(big,3).roll,0);
 assert.ok(Math.abs(roadUserImpactPose(big,3+big.duration*.4).roll)>1);
 assert.equal(roadUserImpactPose(big,3+big.duration+1e-6),null);
});
test('actual gameplay query chooses one crossing and does not reapply contact on the same actor',()=>{
 const a={...p},b={...p,id:'far',z:-1.6},vehicle={...car};let count=0;
 const grids={people:{near:()=>[b,a]},vehicles:{near:()=>[]}};
 applyVehicleIncursion({elapsed:5},vehicle,from,.1,()=>count++,grids);
 assert.equal(count,1);assert.ok(a.roadImpact);assert.equal(b.roadImpact,undefined);
 assert.equal(vehicleRoadUserImpact(car,from,a,shape,.1,5.1),null);
});
test('traffic motorcycle remains a vehicle and receives the selected hit pose without applying a pedestrian debit',()=>{
 const m={...p,kind:undefined,motion:undefined,health:undefined,model:'motorbike',bikeType:'street-motorcycle',npcDriver:true};
 const grids={people:{near:()=>[]},vehicles:{near:()=>[m]}};
 applyVehicleIncursion({elapsed:5},{...car},from,.1,()=>assert.fail('not a walking actor'),grids);
 assert.equal(m.roadImpact.kind,'motorcycle');assert.equal(m.speed,0);
 assert.ok(roadUserImpactPose(m.roadImpact,5.5).strong);
});
