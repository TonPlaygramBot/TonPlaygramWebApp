import test from 'node:test';
import assert from 'node:assert/strict';
import {mappedPublicWaterPoints,WATER_POINT_PAD} from '../webapp/src/games/tirana-environment/publicWaterPoints.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {distance} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';

test('13 archived public-water candidates admit eight unshifted, unobstructed points',()=>{
 const all=NEIGHBOURHOOD.places.filter(r=>r.tags?.amenity==='drinking_water');
 const points=mappedPublicWaterPoints();
 assert.equal(all.length,13);assert.equal(points.length,8);
 assert.ok(points.some(p=>p.z<0) && points.some(p=>p.z>1000));
 for(const p of points){
   const record=all.find(row=>row.id===p.id);
   assert.deepEqual([p.x,p.z],record.point);
   assert.notEqual(record.tags.drinking_water,'no');
   assert.ok(!record.tags.operator);
   assert.ok(!WORLD.roads.some(r=>r.walk&&distance([p.x,p.z],r.a,r.b)<r.w/2+WATER_POINT_PAD));
 }
});
test('real ribbon exclusion suppresses nearby scenery without relocating it',()=>{
 const points=mappedPublicWaterPoints(),{x,z,id}=points[0];
 const guard=ribbonExclusion({width:6,points:[[x-8,z],[x+8,z]]});
 assert.deepEqual(mappedPublicWaterPoints(guard),points.filter(p=>!guard(p.x,p.z,WATER_POINT_PAD)));
 assert.ok(!mappedPublicWaterPoints(guard).some(p=>p.id===id));
 assert.deepEqual(mappedPublicWaterPoints(()=>true),[]);
});
