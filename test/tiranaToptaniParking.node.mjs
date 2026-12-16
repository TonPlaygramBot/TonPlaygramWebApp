import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as original} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as restored} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {containsPoint} from '../webapp/src/games/tirana-landmarks/nativeLocations.mjs';
import {TOPTANI_PARKING_ID,toptaniParkingPlace} from '../webapp/src/games/tirana-city-source/toptaniParking.mjs';
import {corridorRoadMaterialId} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';

test('Toptani parking reference is stable and inside the existing mall footprint',()=>{
 const a=toptaniParkingPlace(original), b=toptaniParkingPlace(restored);
 assert.deepEqual(a,b);
 assert.equal(a.id,TOPTANI_PARKING_ID);
 assert.equal(containsPoint(a.x,a.z,original.buildings.find(p=>String(p.id)==='177186612').p),true);
});
test('parking is omitted on a map with no mapped mall or an invalid shell',()=>{
 assert.equal(toptaniParkingPlace({buildings:[]}),null);
 assert.equal(toptaniParkingPlace({buildings:[{id:'177186612',p:[[0,0],[1,2],[3,NaN]]}]}),null);
});
test('the castle promenade retains its 17 links and adds the castle walk and eastern continuation in both world profiles',()=>{
 for(const world of [original,restored]){
  const paved=world.roads.filter(r=>corridorRoadMaterialId(r)===18);
  assert.equal(paved.filter(r=>r.name==='Shëtitorja Murat Toptani').length,16);
  assert.equal(paved.filter(r=>r.name==='Rruga Murat Toptani').length,1);
  assert.equal(paved.filter(r=>r.name==='Kalaja e Tiranës').length,18);
  assert.equal(paved.filter(r=>!r.name).length,20);
  assert.equal(paved.length,55);
  assert.ok(paved.every(r=>r.walk&&!r.bridge&&!r.tunnel));
 }
});
