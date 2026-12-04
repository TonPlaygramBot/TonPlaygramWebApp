import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD,collideVehicle} from '../shared/engine.mjs';
import {vehicleOverlapsPolygon} from '../shared/vehicleContacts.mjs';
import {mappedCityCrashObstacles,railCrashFootprint,cityCrashObstaclesNear} from '../shared/mappedCityCrashObstacles.mjs';
import {crashResponse} from './CrashSimulation.mjs';

test('parallel rail strips keep the authored gate gap',()=>{
 const a=railCrashFootprint({id:1,edgeIndex:2,a:[0,0],b:[0,4],depth:.18});
 const b=railCrashFootprint({id:1,edgeIndex:3,a:[0,7],b:[0,10],depth:.18});
 assert.notEqual(a.id,b.id);
 const gate={x:0,z:5.5,heading:Math.PI/2,model:'tico'};
 assert.equal(vehicleOverlapsPolygon(gate,a),false);
 assert.equal(vehicleOverlapsPolygon(gate,b),false);
});
test('actual mapped, clearance-filtered rails and trunks reach exact vehicle contact',()=>{
 const t=performance.now(),rows=mappedCityCrashObstacles(WORLD),seen=new Set(rows.map(r=>r.id));
 assert.equal(seen.size,rows.length);
 for(const kind of ['railing','tree']){
   const r=rows.find(x=>x.kind===kind&&x.p.every(([x,z])=>Math.abs(x)<900&&Math.abs(z)<900))||rows.find(x=>x.kind===kind);
   assert.ok(r,kind);
   const x=r.p.reduce((n,p)=>n+p[0],0)/r.p.length,z=r.p.reduce((n,p)=>n+p[1],0)/r.p.length;
   const car={id:'proof',x,z,heading:0,model:'tico'};
   assert.ok(cityCrashObstaclesNear(WORLD,x,z,3).some(q=>q.id===r.id));
   assert.ok(collideVehicle(car).some(q=>q.id===r.id&&q.kind===kind),kind);
 }
 console.log(JSON.stringify({rail:rows.filter(r=>r.kind==='railing').length,tree:rows.filter(r=>r.kind==='tree').length,initAndFixtureMs:Math.round(performance.now()-t)}));
});
test('profiles tune impacts without changing untagged, parking or separating responses',()=>{
 const a={id:'a',vx:20,vz:0,heading:0,speed:20,model:'tico'};
 const wall=crashResponse(a,null,{x:-1,z:0,kind:'building'});
 const tree=crashResponse(a,null,{x:-1,z:0,kind:'tree'});
 const rail=crashResponse(a,null,{x:-1,z:0,kind:'railing'});
 assert.equal(wall.prop,null);assert.equal(tree.prop.visual,'wood');assert.equal(rail.prop.visual,'metal');
 assert.ok(wall.damageA>tree.damageA&&tree.damageA>rail.damageA&&rail.damageA>0);
 assert.equal(crashResponse(a,null,{x:1,z:0,kind:'tree'}),null);
 assert.equal(crashResponse({...a,vx:1},null,{x:-1,z:0,kind:'tree'}).damageA,0);
});
