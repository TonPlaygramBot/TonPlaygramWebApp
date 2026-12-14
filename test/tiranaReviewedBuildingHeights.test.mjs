import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as central} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';
import {CITY_SOURCE} from '../webapp/src/games/tirana-city-source/sourceData.mjs';
import {REVIEWED_BUILDING_HEIGHTS as records,reviewedBuildingHeight} from '../webapp/src/games/tirana-city-source/reviewedBuildingHeights.mjs';

test('both central corrections match exact archived outlines and distinguish a name from level tags',()=>{
 for(const [id,h,level,method] of [['404972899',54.4,17,'name'],['405763973',9.6,3,'levels']]){
  const before=central.buildings.find(b=>b.id===id);
  const archive=CITY_SOURCE.buildings.find(b=>b.id==='way/'+id);
  assert.deepEqual(before.p,archive.p.slice(0,-1));
  assert.equal(records[id].version,archive.version);
  assert.equal(records[id].method,method);
  assert.equal(before.name,archive.tags.name);
  if(method==='name')assert.equal(archive.tags['building:levels'],undefined);
  else assert.equal(archive.tags['building:levels'],String(level));
  const update=reviewedBuildingHeight(before);
  assert.equal(update.h,h);
  assert.equal(update.visualLevels,level);
  assert.equal(update.originalHeight,before.h);
  assert.equal(update.p,before.p);
  assert.equal(update.tags,before.tags);
  assert.match(update.heightBasis,/visual estimate/);
  assert.equal(reviewedBuildingHeight(update),update);
 }
});

test('do not change another numbered apartment, a shifted footprint, a raised part or newly supplied height',()=>{
 const sample=central.buildings.find(b=>b.id==='404972899');
 for(const patch of [
  {id:'different'},{part:true},{minHeight:1},{originalHeight:3.2},{h:60},
  {p:[[0,0],...sample.p.slice(1)]},{name:'17 katëshi nr. 2'},
  {tags:{height:'60'}},{tags:{'building:levels':'15'}}
 ]){
  const next={...sample,...patch};
  assert.equal(reviewedBuildingHeight(next),next);
 }
 const named=CITY_SOURCE.buildings.filter(row=>/^Nëntë katëshi/.test(row.tags.name));
 assert.equal(named.length,4);
 for(const record of named){
  const b=central.buildings.find(b=>'way/'+b.id===record.id);
  assert.equal(record.tags['building:levels'],'9');
  assert.equal(b.h,28.8);
  assert.equal(reviewedBuildingHeight(b),b);
 }
});

test('Tahir Sinani exception only applies to the documented conflicting height and floor pair',()=>{
 const sample={id:'838247433',h:1,p:[[-2050.26,-1165.98],[0,1],[1,1],[0,0]],tags:{height:'1','building:levels':'8'}};
 const next=reviewedBuildingHeight(sample);
 assert.equal(next.h,25.6);
 assert.equal(next.tags.height,'1');
 for(const patch of [{height:'23'},{'building:levels':'1'},{height:undefined}]){
  const other={...sample,tags:{...sample.tags,...patch}};
  assert.equal(reviewedBuildingHeight(other),other);
 }
});
