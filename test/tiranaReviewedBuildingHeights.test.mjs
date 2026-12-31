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

test('Tirana photo estimates apply only to the exact mapped footprints and retain shop clearance', async () => {
 const {NEIGHBOURHOOD}=await import('../webapp/src/games/tirana-neighbourhood/data.mjs');
 const {facadeEdges}=await import('../webapp/src/games/tirana-city-source/sourceCore.mjs');
 const {reviewedFrontage}=await import('../webapp/src/games/tirana-neighbourhood/reviewedFrontage.mjs');
 const observations=[['1170406859',6,1],['1170406860',4,1],['1170406861',4,1],['1170406862',5,3],
  ['400651071',3,2],['1010185352',6,2],['1196135047',4,2],['1196135182',4,1],
  ['471736071',3,2],['1243582165',3,2],['725969177',5,1],['725983913',5,2],['726180756',5,1],
  ['1188700754',8,2],['725980211',8,3],['443666780',7,2],
  ['1210708942',6,1],
  ['651919188',5,2],
  ['462428113',5,2],['462428112',5,2],['1264125166',2,1],['443666789',6,2]];
 assert.deepEqual(observations.map(([id])=>id).sort(),Object.keys(records).filter(id=>records[id].method==='photo').sort());
 for (const [id,count,fronts] of observations){
  const source=NEIGHBOURHOOD.buildings.find(row=>row.id===id);
  assert.equal(source.h,3.2);
  const b=reviewedBuildingHeight(source);
  assert.equal(b.h,count*32/10,id);
  assert.equal(b.visualLevels,count);
  assert.equal(b.heightSource,'unknown');
  assert.match(b.visualHeightSource,/^https:\/\/panoramax\.xyz\/#pic=/);
  assert.equal(b.p,source.p);
  assert.equal(b.tags,source.tags);
  assert.equal(reviewedBuildingHeight(b),b);
  const rows=Array.from({length:count},(_,i)=>({y:(i+.52)*3.2}));
  const faces=facadeEdges(b.p);
  const details=faces.map(edge=>reviewedFrontage(b,edge,rows));
  assert.equal(details.filter(parts=>parts.length).length,fronts);
  for (const [i,parts] of details.entries()){
   assert.deepEqual(reviewedFrontage(source,faces[i],rows),[]);
   for (const part of parts){
    assert.ok(part.w>0&&part.h>0&&part.d>0);
    assert.ok(part.u-part.w/2>=0&&part.u+part.w/2<=faces[i].length);
    assert.ok(part.y-part.h/2>3.2);
    assert.ok(part.y+part.h/2<=b.h+.05);
    assert.ok(part.z+part.d/2<1);
   }
  }
  const changed=source.p.map(([x,z],i)=>[x+(i===1 ? .01 : 0),z]);
  for (const patch of [{p:changed},{holes:[[]]},{levels:8},{heightSource:'height'},
   {tags:{...source.tags,building:source.tags.building==='yes'?'retail':'yes'}},{tags:{...source.tags,'building:levels':'4'}},
   {tags:{...source.tags,height:'14.8'}}]){
   const updated={...source,...patch};
   assert.equal(reviewedBuildingHeight(updated),updated);
  }
 }
});

test('three named public hotel exteriors support conservative storey minima on their exact retained outlines',async()=>{
 const {NEIGHBOURHOOD}=await import('../webapp/src/games/tirana-neighbourhood/data.mjs');
 const cases=[['682795203',6,'Starlight Hotel'],['475693726',4,'Eler Hotel'],['726958441',4,'Hotel Victoria']];
 for(const [id,count,name] of cases){
  const raw=NEIGHBOURHOOD.buildings.find(b=>b.id===id),row=records[id];
  assert.equal(raw.name,name);
  assert.equal(raw.h,3.2);
  assert.equal(row.method,'named-exterior');
  assert.equal(row.reviewedOn,'2026-12-31');
  assert.match(row.photo,/^https:\/\//);
  assert.match(row.reference,/^https:\/\//);
  const updated=reviewedBuildingHeight(raw);
  assert.equal(updated.h,count*32/10);
  assert.equal(updated.visualLevels,count);
  assert.equal(updated.originalHeight,3.2);
  assert.equal(updated.p,raw.p);
  assert.equal(updated.tags,raw.tags);
  assert.equal(updated.heightSource,'unknown');
  assert.equal(updated.visualHeightSource,row.photo);
  assert.match(updated.heightBasis,/Minimum visible/);
  assert.equal(reviewedBuildingHeight(updated),updated);
  const moved=raw.p.map(([x,z],i)=>[x+(i===1?.01:0),z]);
  for(const patch of [
    {name:'Different hotel'},{p:moved},{part:true},{minHeight:1},{roofHeight:1},{roofShape:'gabled'},{holes:[raw.p]},{polygons:[raw.p]},
    {h:5},{heightSource:'height'},{levels:1},{originalHeight:3.2},
    ...[['name','Other'],['addr:street','Different road'],['tourism','motel'],['building','retail'],['building:levels','9'],['height','20'],['roof:height','2'],['roof:levels','1'],['building:part','yes'],['building:parts','vertical'],['roof:shape','gabled'],['min_height','1']]
     .map(([key,value])=>({tags:{...raw.tags,[key]:value}}))
  ]){
   const revised={...raw,...patch};
   assert.equal(reviewedBuildingHeight(revised),revised,id);
  }
 }
});
