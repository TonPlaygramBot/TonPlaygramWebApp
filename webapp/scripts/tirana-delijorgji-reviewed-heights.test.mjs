import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {cityBase} from '../src/games/tirana-neighbourhood/urbanBase.mjs';
import {WORLD as street} from '../src/games/tiranastreets/shared/world.mjs';
import {WORLD as career} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as kart} from '../src/games/kartroyale/racingWorld.mjs';
import {reviewedBuildingHeight,REVIEWED_BUILDING_HEIGHTS} from '../src/games/tirana-city-source/reviewedBuildingHeights.mjs';
const ids=['1184315630','1184315631'];
const base=cityBase();
for(const id of ids){
 const raw=base.buildings.find(b=>b.id===id);
 test(id+' active exact source geometry and equivalent height in three modes',()=>{
  assert.equal(raw.h,3.2);assert.equal(raw.heightSource,'unknown');
  assert.equal(raw.tags['building:levels'],undefined);
  for(const w of [street,career,kart]){
   const matches=w.buildings.filter(b=>b.id===id);assert.equal(matches.length,1);
   const b=matches[0];assert.equal(b.h,28.8);assert.equal(b.originalHeight,3.2);assert.equal(b.visualLevels,9);
   assert.deepEqual(b.p,raw.p);assert.deepEqual(b.holes,raw.holes);assert.deepEqual(b.tags,raw.tags);
   assert.equal(b.heightSource,'unknown');assert.equal(b.reviewedWall,undefined);assert.equal(b.neighbourhood,true);
   assert.match(b.heightBasis,/visual estimate/);assert.match(b.visualHeightSource,/page=28$/);
  }
 });
 test(id+' rejects changed source, explicit vertical data, altered footprint and nonwhole shell',()=>{
  const row=REVIEWED_BUILDING_HEIGHTS[id];assert.equal(row.levels,9);assert.equal(row.version,1);
  const moved=raw.p.map(p=>[...p]);moved[1][0]+=.02;
  const cases=[{...raw,h:12.8},{...raw,originalHeight:3.2},{...raw,heightSource:'levels'},{...raw,levels:2},
   {...raw,tags:{...raw.tags,height:'16'}},{...raw,tags:{...raw.tags,'building:levels':'6'}},
   {...raw,tags:{building:'industrial'}},{...raw,p:moved},{...raw,part:true},{...raw,minHeight:2},
   {...raw,roofHeight:1.5},{...raw,tags:{...raw.tags,'building:part':'yes'}},
   {...raw,tags:{...raw.tags,'building:min_level':'2'}},{...raw,tags:{...raw.tags,'roof:height':'2'}},
   {...raw,tags:{...raw.tags,'roof:levels':'1'}},{...raw,tags:{...raw.tags,min_height:'2'}},
   {...raw,holes:[raw.p.slice(0,3)]},{...raw,polygons:[[raw.p]]}];
  for(const b of cases)assert.equal(reviewedBuildingHeight(b),b);
 });
}
test('seven neighbouring known 9-level rows retain original source levels and six Mangalem rows stay unreviewed',()=>{
 for(let i=659792494;i<=659792500;i++){
  const b=career.buildings.find(b=>b.id===String(i));assert.equal(b.h,28.8);assert.equal(b.tags['building:levels'],'9');
 }
 for(let i=1512253120;i<=1512253125;i++){
  assert.equal(REVIEWED_BUILDING_HEIGHTS[String(i)],undefined);
  assert.equal(career.buildings.find(b=>b.id===String(i)).h,3.2);
 }
});
