import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedFrontage} from './reviewedFrontage.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';

const examples=[
 {id:'732730001',edges:[0,3],levels:3,limit:90},
 {id:'424832544',edges:[10,11],levels:6,limit:700},
 {id:'1268839477',edges:[1],levels:4,limit:300},
 {id:'1210708944',edges:[3],levels:4,limit:400},
 {id:'1185063314',edges:[4],levels:4,limit:450},
];
for(const {id,edges,levels,limit} of examples){
 const source=NEIGHBOURHOOD.buildings.find(b=>b.id===id);
 const feature=reviewedBuildingHeight(source);
 const rows=Array.from({length:levels},(_,i)=>({y:(i+.52)*3.2}));
 test(id+' authors only the observed edges above the shop zone',()=>{
  assert.strictEqual(feature.p,source.p);
  assert.deepEqual([feature.reviewedElevation].flat(),edges);
  assert.equal(feature.visualLevels,levels);
  assert.ok(Math.abs(feature.h-levels*3.2)<1e-8);
  let count=0;
  for(const edge of facadeEdges(feature.p)){
   const selected=edges.includes(feature.p.indexOf(edge.a));
   const parts=reviewedFrontage(feature,edge,rows);
   assert.equal(parts.length>0,selected);
   if(!selected)continue;
   assert.ok(parts.some(p=>p.bay));
   for(const p of parts){
    assert.ok(p.w>0&&p.h>0&&p.d>0);
    assert.ok(p.u-p.w/2>=-1e-8&&p.u+p.w/2<=edge.length+1e-8);
    assert.ok(p.y-p.h/2>=3.24-1e-8&&p.y+p.h/2<=feature.h+1e-8);
    assert.ok(p.z+p.d/2<1.4);
   }
   count+=parts.length;
   assert.deepEqual(reviewedFrontage(feature,edge,rows.slice(1)),[]);
  }
  assert.ok(count<limit);
 });
 test(id+' keeps newer explicit metadata authoritative',()=>{
  for(const tags of [{'building:material':'brick'},{'building:colour':'pink'}]){
   const variant=reviewedBuildingHeight({...source,tags:{...source.tags,...tags}});
   assert.equal(variant.visualLevels,levels);
   assert.equal(variant.reviewedWall,undefined);
   assert.equal(variant.reviewedElevation,undefined);
  }
  const p=source.p.map((v,i)=>i===1?[v[0]+.03,v[1]]:v);
  const moved={...source,p};
  assert.strictEqual(reviewedBuildingHeight(moved),moved);
 });
}
