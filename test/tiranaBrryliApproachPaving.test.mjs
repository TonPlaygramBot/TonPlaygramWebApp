import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {generatedPavingRing,roadRing,splitRoadCells} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';
test('only the two exact Brryli left visual aprons are removed, without changing the ordinary road ring',()=>{
 const paths=WORLD.roads.filter(r=>r.way==='23822028');
 assert.deepEqual(paths.map(r=>r.id),['23822028:0','23822028:1']);
 for(const r of paths){
  assert.ok(!r.bridge&&!r.walk);
  const leftClipped=generatedPavingRing(r),dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
  const cross=p=>(-(p[0]-r.a[0])*dz+(p[1]-r.a[1])*dx)/len;
  const span=leftClipped.map(cross);
  assert.ok(Math.abs(Math.min(...span))<1e-8);
  assert.ok(Math.abs(Math.max(...span)-(r.w+3.8)/2)<1e-8);
  assert.ok(roadRing(r));
  assert.ok(splitRoadCells([r]).size>0);
  for(const rewrite of [{id:'23822028:9'},{way:'111'},{tags:{...r.tags,'sidewalk:right':'yes'}}]){
   assert.deepEqual(generatedPavingRing({...r,...rewrite}),roadRing(r,r.w+3.8));
  }
 }
});
test('the separately mapped right-footway approach and elevated bridge retain ownership',()=>{
 const shore=WORLD.roads.find(r=>r.id==='1225086424:1'),bridge=WORLD.roads.find(r=>r.id==='1225086425:0');
 assert.ok(shore.walk&&!shore.bridge&&bridge.walk&&bridge.bridge);
 assert.deepEqual(shore.b,bridge.a);assert.equal(shore.tags.footway,'sidewalk');
 assert.deepEqual(generatedPavingRing(shore),roadRing(shore));
 assert.equal(generatedPavingRing(bridge),null); // InfrastructureLayer already owns elevated deck.
 const r=WORLD.roads.find(r=>r.id==='23822028:1');
 const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1];
 const across=(-(shore.b[0]-r.a[0])*dz+(shore.b[1]-r.a[1])*dx)/Math.hypot(dx,dz);
 assert.ok(across>r.w/2+1.2);
});
