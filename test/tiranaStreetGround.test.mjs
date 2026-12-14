import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {pavementFinish,pathAggregate,margin} from '../webapp/src/games/tirana-environment/pavementFinish.mjs';
import {reviewedSurface,streetSurfaceStyle} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import {margins} from '../webapp/src/games/tirana-environment/marginEvidence.mjs';

test('each audited margin belongs to the same oriented segment and side in both games',()=>{
 const rows=new Map(margins.map(row=>[row.slice(0,5).join(),row]));
 assert.equal(rows.size,678);
 assert.equal(new Set(margins.map(row=>row[0])).size,126);
 for(const world of [WORLD,november]){
  const counts={},paths={};
  let hits=0;
  for(const road of world.roads){
   const r=reviewedSurface(road);
   if(r.walk&&streetSurfaceStyle(r,true)===20){
    const code=Math.round(127+127*(pathAggregate(r)?.bias??0));
    paths[code]=(paths[code]??0)+1;
   }
   const row=rows.get([r.way,...r.a,...r.b].join());
   if(!row)continue;
   hits++;
   assert.equal(road,r);
   const base=streetSurfaceStyle(r,true);
   assert.equal(row[5],base);
   for(const right of [false,true]){
    const expected=row[right?7:6];
    if(!expected)continue;
    assert.equal(margin(r.tags,right?'right':'left'),expected);
    const code=pavementFinish(r,base,right);
    assert.equal(code,expected.startsWith('no:')?29:{paving_stones:28,concrete:19,sett:27}[expected]);
    counts[code]=(counts[code]??0)+1;
   }
  }
  assert.equal(hits,rows.size);
  assert.deepEqual(counts,{19:28,27:2,28:166,29:938});
  assert.deepEqual(paths,{0:1236,127:757,191:458,254:210});
 }
});

test('Bardhyl keeps the kerbless left margin and right pavers only with matching geometry, layer and tags',()=>{
 const road=WORLD.roads.find(r=>r.way==='725443508'&&r.a[0]===1129.86);
 const base=streetSurfaceStyle(road,true);
 assert.equal(base,10);
 assert.deepEqual([false,true].map(side=>pavementFinish(road,base,side)),[29,28]);
 for(const change of [{a:road.b,b:road.a},{way:'1'},{bridge:true},{tunnel:true},{access:'private'},
   {cycle:true},{walk:true},{layer:1},{b:[road.b[0]+.01,road.b[1]]},
   {tags:{...road.tags,'sidewalk:right':'separate'}},{tags:{...road.tags,'sidewalk:right:surface':'sett'}}]){
  assert.equal(pavementFinish({...road,...change},base,true),base);
 }
 assert.equal(pavementFinish(road,base),base);
});
