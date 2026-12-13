import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../webapp/src/games/tiranastreets/shared/world.mjs';
import { LANDMARK_DATA } from '../webapp/src/games/tirana-city-source/landmarkData.mjs';
import { CANOPY_TREES } from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import { CITY_COMPLETION } from '../webapp/src/games/tirana-city-completion/data.mjs';
import { NEIGHBOURHOOD } from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import { MAPPED_PARKS } from '../webapp/src/games/tirana-environment/mappedAmenitiesCore.mjs';
import { insideRing } from '../webapp/src/games/tirana-environment/surfaceCore.mjs';
import { segmentDistance } from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import { RINIA_BEDS, RINIA_SEATS, RINIA_PONDS, keepRiniaTree } from '../webapp/src/games/tirana-environment/riniaGardens.mjs';

const park=MAPPED_PARKS.find(s=>s.id==='way/248355618').ring;
const lawn=new Map(CITY_COMPLETION.greenAreas.map(t=>[Number(t.id.split('/')[1]),t.p]));
lawn.set(248355618,park);
for(const [id,x,z] of [[1111644199,-74.73,296.68],[1111644200,-70.34,318.73]]){
  lawn.set(id,WORLD.parks.find(r=>Math.hypot(r[0][0]-x,r[0][1]-z)<.02));
}
const nearby=([x,z])=>x>=-153&&x<=65&&z>=169&&z<=430;
const paths=WORLD.roads.filter(r=>nearby(r.a)||nearby(r.b));
const buildings=WORLD.buildings.filter(b=>b.p.some(nearby));
const obstacles=CANOPY_TREES.filter(keepRiniaTree).concat(CITY_COMPLETION.fixtures)
  .filter(t=>nearby([t.x,t.z]));

test('the park canopy keeps every source tree and clears only estimated trunks inside the Taivani basin',()=>{
  const skipped=CANOPY_TREES.filter(t=>!keepRiniaTree(t));
  assert.equal(skipped.length,4);
  for(const t of skipped){
    assert.ok(insideRing([t.x,t.z],LANDMARK_DATA.fountain.p));
    assert.equal(t.zone,'estimated-area-canopy');
    assert.ok(keepRiniaTree({...t,id:'node/1',zone:'garden'}));
  }
});

test('all rendered flower borders fit their lawns and stay off the paths, trees and fountain',()=>{
  const sources=new Set();
  for(const [way,x,z,yaw,length,depth] of RINIA_BEDS){
    const ring=lawn.get(way);
    assert.ok(ring,String(way));
    sources.add(way);
    const dx=Math.cos(yaw),dz=Math.sin(yaw);
    const near=paths.filter(r=>segmentDistance(x,z,r.a,r.b)<12);
    for(const i of [-.49,0,.49]) for(const j of [-.49,0,.49]){
      const p=[x+i*dx*length-j*dz*depth,z+i*dz*length+j*dx*depth];
      assert.ok(insideRing(p,ring)&&insideRing(p,park),String([way,x,z]));
      assert.ok(!insideRing(p,LANDMARK_DATA.fountain.p));
      assert.ok(!buildings.some(b=>insideRing(p,b.p)));
      for(const r of near)assert.ok(segmentDistance(...p,r.a,r.b)-r.w/2>(r.walk?.24:2.55));
      assert.ok(!obstacles.some(t=>Math.hypot(t.x-p[0],t.z-p[1])<.55));
    }
  }
  assert.equal(sources.size,14);
});

test('seat aprons match existing bench IDs and pond edging matches the water polygons',()=>{
  const seats=new Map(NEIGHBOURHOOD.places.filter(p=>p.tags.amenity==='bench').map(p=>[p.id,p.point]));
  assert.equal(RINIA_SEATS.length,10);
  for(const [node,x,z] of RINIA_SEATS)assert.deepEqual(seats.get('node/'+node),[x,z]);
  for(const [,ring] of RINIA_PONDS)assert.ok(WORLD.water.some(p=>Array.isArray(p)&&JSON.stringify(p)===JSON.stringify(ring)));
});
