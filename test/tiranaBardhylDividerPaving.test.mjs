import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as shared} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as standalone} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {generatedPavingRing,roadRing} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

const ids=['725443508:2','725991927:0','725991927:1'];
function signedDistances(points,r){
 const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
 return points.map(p=>(-(p[0]-r.a[0])*dz+(p[1]-r.a[1])*dx)/len);
}
test('three shared visual donors retain exterior sidewalk, not center-divider side',()=>{
 for(const world of [shared,standalone]){
  const roads=ids.map(id=>world.roads.find(r=>r.id===id));
  assert.ok(roads.every(r=>r.name==='Rruga Bardhyl'&&r.tags.sidewalk==='right'));
  const d1=roads[0].b.map((v,i)=>v-roads[0].a[i]),d2=roads[1].b.map((v,i)=>v-roads[1].a[i]);
  assert.ok(d1[0]*d2[0]+d1[1]*d2[1]<0);
  for(const r of roads){
   const visual=signedDistances(generatedPavingRing(r),r),carriage=signedDistances(roadRing(r),r);
   assert.ok(Math.abs(Math.min(...visual))<1e-8);
   assert.ok(Math.abs(Math.max(...visual)-(r.w+3.8)/2)<1e-8);
   assert.ok(Math.min(...carriage)<0&&Math.max(...carriage)>0);
   for(const change of [{id:r.id+':other'},{way:'725991928'},{oneway:false},{layer:1},
     {tunnel:true},{tags:{...r.tags,sidewalk:'both'}}]){
    const changed={...r,...change};
    assert.deepEqual(generatedPavingRing(changed),roadRing(changed,changed.w+3.8));
   }
  }
 }
});
test('mapped footways and adjacent Bardhyl road slices retain their normal ownership',()=>{
 for(const id of ['1232987335:6','1232987335:7']){
  const path=shared.roads.find(r=>r.id===id);
  assert.ok(path?.walk&&!path.bridge);
  assert.deepEqual(generatedPavingRing(path),roadRing(path));
 }
 for(const r of shared.roads.filter(r=>r.name==='Rruga Bardhyl'&&!ids.includes(r.id)&&!r.walk&&!r.bridge)){
  assert.deepEqual(generatedPavingRing(r),roadRing(r,r.w+3.8));
 }
});
