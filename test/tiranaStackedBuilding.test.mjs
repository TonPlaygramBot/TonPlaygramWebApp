import test from 'node:test';
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {mappedStoreys} from '../webapp/src/games/tirana-neighbourhood/mappedStoreys.mjs';
import {reviewedBuildingHeight} from '../webapp/src/games/tirana-city-source/reviewedBuildingHeights.mjs';

const pair=['1162062322','746306364'].map(id=>NEIGHBOURHOOD.buildings.find(b=>b.id===id));
const resolve=buildings=>buildings.map(b=>reviewedBuildingHeight(b,buildings));

test('two overlapping placeholders become a podium and a raised volume without duplicating floor six',()=>{
 const [base,top]=resolve(pair);
 assert.deepEqual(pair.map(b=>b.h),[3.2,3.2]);
 assert.equal(base.h,19.2);
 assert.equal(top.minHeight,base.h);
 assert.equal(top.h,28.8);
 assert.equal(top.foundation,pair[0]);
 assert.equal(top.part,true);
 assert.deepEqual([base,top].map(b=>mappedStoreys(b).length),[6,3]);
 for(const [i,b] of [base,top].entries()){
  assert.strictEqual(b.p,pair[i].p);
  assert.strictEqual(b.tags,pair[i].tags);
  assert.equal(b.visualHeightSource,'https://www.openstreetmap.org/way/'+b.id);
  assert.match(b.heightBasis,/visual estimate/);
  for(const row of mappedStoreys(b)){
   assert.ok(row.y-row.height/2>b.minHeight);
   assert.ok(row.y+row.height/2<b.h);
  }
  assert.strictEqual(reviewedBuildingHeight(b,[base,top]),b);
 }
});

test('a missing, moved or re-tagged partner invalidates both estimates',()=>{
 for(const i of [0,1]){
  const raw=pair[i];
  assert.strictEqual(resolve([raw])[0],raw);
  for(const change of [
   {tags:{...raw.tags,height:'20'}},{tags:{...raw.tags,'building:levels':'6'}},
   {p:[...raw.p.slice(0,-1),[0,0]]},{part:true},{h:4},{originalHeight:3.2}
  ]){
   const source=pair.slice();
   source[i]={...raw,...change};
   resolve(source).forEach((b,j)=>assert.strictEqual(b,source[j]));
  }
 }
});
