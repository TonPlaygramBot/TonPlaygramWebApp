import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD as world} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {todiSparFrontages} from '../webapp/src/games/tirana-tabakeve/todiSparFrontages.mjs';

test('four original storefronts use retained hosts and leave clearance for the pavement',()=>{
 const bays=todiSparFrontages(world);
 assert.deepEqual(bays.map(x=>x.style),['spar','electric','pizza','gym']);
 const [spar,,pizza,gym]=bays;
 assert.equal(spar.buildingId,'736721581');
 assert.equal(pizza.buildingId,'682723386');
 assert.equal(pizza.x,gym.x);
 assert.ok(pizza.base+pizza.height<gym.base);
 assert.equal(pizza.furniture,true);
 for(const bay of bays){
  for(const road of world.roads.filter(r=>r.way==='553084732'&&!r.walk)){
   const normal=[Math.sin(bay.yaw),Math.cos(bay.yaw)];
   assert.ok(segmentDistance(bay.x+normal[0]*.95,bay.z+normal[1]*.95,road.a,road.b)>road.w/2+.30+1.20);
   if(bay.furniture)assert.ok(segmentDistance(bay.x+normal[0]*.82,bay.z+normal[1]*.82,road.a,road.b)>road.w/2+.54+1.20);
  }
 }
});
test('never guesses missing geometry or puts cafe furniture in the carriageway',()=>{
 assert.deepEqual(todiSparFrontages({...world,roads:[]}),[]);
 assert.deepEqual(todiSparFrontages({...world,buildings:[]}),[]);
 const wider={...world,roads:world.roads.map(r=>r.way==='553084732'?{...r,w:r.w+1.5}:r)};
 assert.ok(!todiSparFrontages(wider).some(x=>x.furniture));
});
