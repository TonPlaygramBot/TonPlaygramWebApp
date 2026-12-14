import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {streetSurfaceStyle,reviewedSurface} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import {grassMedian,pavementFinish,pavementFrame} from '../webapp/src/games/tirana-environment/pavementFinish.mjs';

for(const [profile,world] of [['main',WORLD],['November',november]]){
 test(profile+' Ali Demi pavers follow each way and preserve the road palette',()=>{
  const rows=world.roads.filter(r=>r.name==='Rruga Ali Demi').map(reviewedSurface);
  assert.equal(rows.length,109);
  let both=0;
  for(const r of rows){
   assert.equal(streetSurfaceStyle(r),5);
   const base=streetSurfaceStyle(r,true);
   assert.equal(pavementFinish(r,base,true),28);
   const left=pavementFrame(r).left;
   assert.equal(pavementFinish(r,base,false),left?28:29);
   if(left)both++;
   for(const stale of [{way:null},{name:'Rruga Petro Nini Luarasi'},{bridge:true},{walk:true},{tags:{}}]){
    assert.equal(pavementFinish({...r,...stale},base,true),5);
   }
  }
  assert.equal(both,104);
 });
 test(profile+' the planted median is limited to opposing left verges on the photographed Sauk approach',()=>{
  const rows=world.roads.filter(r=>grassMedian(r,false));
  assert.equal(rows.length,32);
  assert.deepEqual([...new Set(rows.map(r=>r.way))].sort(),['358955883','358955890']);
  for(const r of rows){
   assert.equal(grassMedian(r,true),false);
   assert.equal(grassMedian({...r,bridge:true},false),false);
   assert.equal(grassMedian({...r,tags:{sidewalk:'both'}},false),false);
   assert.equal(grassMedian({...r,b:[r.b[0],1650]},false),false);
   assert.equal(pavementFinish(r,streetSurfaceStyle(r,true),false),29);
   assert.equal(pavementFrame(r).left,false);
   assert.equal(pavementFrame(r).right,true);
  }
 });
}
