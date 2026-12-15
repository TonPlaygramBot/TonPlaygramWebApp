import test from 'node:test';
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {insidePolygon} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {PHOTO_CHECKED_OCCUPANCY,REVIEWED_INDOOR_LEVELS} from '../webapp/src/games/tirana-city-source/reviewedIndoorLevels.mjs';
import {reviewedBuildingHeight} from '../webapp/src/games/tirana-city-source/reviewedBuildingHeights.mjs';

test('every indoor witness is inside one retained shell and only above-ground storeys contribute to its minimum',()=>{
 const evidence=new Set();
 for(const [id,row] of Object.entries(REVIEWED_INDOOR_LEVELS)){
  const raw=NEIGHBOURHOOD.buildings.find(b=>b.id===id);
  const result=reviewedBuildingHeight(raw);
  assert.equal(raw.h,3.2);
  assert.equal(result.originalHeight,raw.h);
  assert.equal(result.tags,raw.tags);
  assert.equal(result.p,raw.p);
  assert.equal(result.heightSource,'unknown');
  assert.equal(result.levels,null);
  assert.equal(reviewedBuildingHeight(result),result);
  assert.match(result.heightBasis,/Minimum from mapped indoor occupancy/);
  assert.ok(row.nodes.length>=2);
  for(const [node,version,level,x,z] of row.nodes){
   assert.ok(Number.isInteger(node)&&version>0&&Number.isInteger(level)&&!evidence.has(node));
   evidence.add(node);
   const contained=WORLD.buildings.filter(b=>insidePolygon(x,z,b.p)&&!b.holes?.some(h=>insidePolygon(x,z,h)));
   assert.deepEqual(contained.map(b=>b.id),[id],String(node));
  }
  const maximum=Math.max(...row.nodes.map(n=>n[2]));
  assert.ok(maximum>0);
  assert.equal(result.visualLevels,maximum+1);
  const [node,version]=row.nodes.find(n=>n[2]===maximum);
  assert.equal(result.visualHeightSource,'https://www.openstreetmap.org/node/'+node+'/history/'+version);
  assert.equal(result.h,(maximum+1)*32/10);
 }
 assert.equal(evidence.size,20);
});

test('a changed outline, new tags, multipart geometry or a real height always supersedes the occupancy estimate',()=>{
 for(const id of Object.keys({...REVIEWED_INDOOR_LEVELS,...PHOTO_CHECKED_OCCUPANCY})){
  const raw=NEIGHBOURHOOD.buildings.find(b=>b.id===id);
  const moved=raw.p.map(([x,z],i)=>[x,z+(i===1?.01:0)]);
  for(const patch of [{p:moved},{part:true},{polygons:[raw.p]},{holes:[raw.p]},{minHeight:1},{roofHeight:1},
      {originalHeight:2},{levels:1},{heightSource:'height'},{h:7},
      ...['building','height','building:levels','roof:levels','building:min_level','min_height','building:part']
        .map(key=>({tags:{...raw.tags,[key]:'1'}}))]){
   const changed={...raw,...patch};
   assert.equal(reviewedBuildingHeight(changed),changed);
  }
 }
});

test('street imagery limits the height where the mapped indoor floor could imply additional hidden rows',()=>{
 const tiers={'713119300':2,'56015578':3,'1211063208':3,'1241934700':4};
 const checked=new Set();
 for(const [id,count] of Object.entries(tiers)){
  const row=PHOTO_CHECKED_OCCUPANCY[id];
  const raw=NEIGHBOURHOOD.buildings.find(b=>b.id===id);
  const b=reviewedBuildingHeight(raw);
  assert.equal(b.originalHeight,3.2);
  assert.equal(b.tags,raw.tags);
  assert.equal(b.p,raw.p);
  assert.equal(b.heightSource,'unknown');
  assert.equal(b.visualLevels,count);
  assert.equal(b.h,count*32/10);
  assert.equal(b.visualHeightSource,row.photo);
  assert.match(row.photo,/^https:\/\/panoramax\.xyz\/#pic=[a-f0-9-]{36}$/);
  assert.equal(reviewedBuildingHeight(b),b);
  assert.equal(WORLD.buildings.find(o=>o.id===id).h,b.h);
  assert.ok(count<=1+Math.max(...row.nodes.map(n=>n[2])));
  for(const [node,version,level,x,z] of row.nodes){
   assert.ok(Number.isInteger(node)&&version>0&&Number.isInteger(level)&&!checked.has(node));
   checked.add(node);
   const matches=WORLD.buildings.filter(o=>insidePolygon(x,z,o.p)&&!o.holes?.some(h=>insidePolygon(x,z,h)));
   assert.deepEqual(matches.map(o=>o.id),[id],String(node));
  }
 }
 assert.equal(checked.size,7);
 assert.deepEqual(PHOTO_CHECKED_OCCUPANCY['713119300'].nodes.map(n=>n[2]),[1,1,0,0]);
});
