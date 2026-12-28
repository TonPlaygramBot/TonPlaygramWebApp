import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../webapp/src/games/tirana-street-life/districtShops.mjs';
import {SITE_STATUS} from '../webapp/src/games/tirana-neighbourhood/constructionStatusData.mjs';
import {BUSINESS_SITES} from '../webapp/src/games/tirana-city-source/businessSites.mjs';
import {FOOTPRINTS} from '../webapp/src/games/tirana-city-source/reviewedFootprintData.mjs';
import {reviewFootprint} from '../webapp/src/games/tirana-city-source/reviewedFootprints.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {WORLD,collisionSolids} from '../webapp/src/games/tiranastreets/shared/engine.mjs';
import {WORLD as november,collisionSolids as novemberSolids} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {URBAN_RACE_ROUTES} from '../webapp/src/games/kartroyale/urban-race-routes.mjs';
import {distance,inside,spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {roadBendCaps,roadRing,signedArea,bounds} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';
import {compareArea,rings} from '../webapp/scripts/tirana/areaIdentity.mjs';

const local=createRequire(new URL('../webapp/package.json',import.meta.url));
const clip=local('polygon-clipping');
const {ShapeUtils,Vector2}=local('three');
const ids=Object.keys(FOOTPRINTS);
const area=ring=>Math.abs(signedArea(ring));

test('a new archive, a raised part or a courtyard cannot inherit an older outer ring',()=>{
 const id=ids[0],{from,to,version}=FOOTPRINTS[id];
 const raw={id,p:structuredClone(from),h:7.2,tags:{building:'yes'}};
 const active=reviewFootprint(raw);
 assert.deepEqual(active,{...raw,p:to,footprintVersion:version});
 assert.deepEqual(raw.p,from);
 assert.equal(reviewFootprint(active),active);
 for(const patch of [{p:from.slice(1)},{p:[...from].reverse()},{holes:[from]},{minHeight:2},{part:true},{polygons:[from]}]){
  const other={...raw,...patch};
  assert.equal(reviewFootprint(other),other);
 }
});

test('only a full cyclic ring match can be equivalent at source precision',()=>{
 const source=[[[5,0],[6,0],[6,4],[5,4]]];
 const p=[[5,4],[6,4],[6,0],[5,0]];
 assert.equal(compareArea(source,{p}),'exact');
 assert.equal(compareArea(source,{p:[[5,4.004],...p.slice(1)]}),'precision');
 assert.equal(compareArea(source,{p:[[5,4.006],...p.slice(1)]}),'changed');
 assert.equal(compareArea(source,{p:[p[2],p[1],p[3],p[0]]}),'changed');
 assert.equal(compareArea(source,{p,holes:[p]}),'changed');
});

test('the only edited business-sign host preserves its complete sign bay and tenant anchor',()=>{
 const signs=BUSINESS_SITES.sites.filter(site=>FOOTPRINTS[site.buildingId]);
 assert.deepEqual(signs.map(s=>s.id),['business/node/11638953393:1174102242']);
 const [sign]=signs,{from,to}=FOOTPRINTS[sign.buildingId];
 assert.ok(inside(...sign.anchor,from)&&inside(...sign.anchor,to));
 for(const p of [from,to]){
  const a=p[3],b=p[4];
  assert.deepEqual([a,b],[[-531.83,-1272.22],[-558.6,-1268.11]]);
  const d=[sign.x,sign.z];
  assert.ok(distance(d,a,b)<.6);
  assert.ok(Math.min(...[a,b].map(q=>Math.hypot(d[0]-q[0],d[1]-q[1])))>sign.width/2);
 }
});

test('the reviewed shopfront hosts keep each occupied wall and the neighbouring facade clearance',()=>{
 const sites=[...ADDITIONAL_COMMERCIAL_FRONTAGES,...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts]
  .filter(site=>FOOTPRINTS[site.buildingId]);
 assert.deepEqual(sites.map(site=>String(site.buildingId)).sort(),
  ['1227695392','369730249','369730249','534559998','534559998','824830862']);
 for(const {x,z,width,buildingId:id} of sites){
  const {from,to}=FOOTPRINTS[id];
  const occupiedEdges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]])
   .filter(([a,b])=>distance([x,z],a,b)<=width/2+1);
  const original=occupiedEdges(from);
  assert.ok(original.length>0,id);
  assert.deepEqual(occupiedEdges(to),original,id);
 }
});

test('the named residential towers and active construction sites retain their height and classification',()=>{
 const tower=WORLD.buildings.find(b=>b.id==='909192284');
 assert.equal(tower.name,'Tirana Vertical Forest');
 assert.equal(tower.h,75);
 assert.equal(tower.p.length,5);
 assert.equal(tower.footprintVersion,5);
 assert.equal(WORLD.buildings.find(b=>b.id==='474595616').name,'Siri');
 const sites=NEIGHBOURHOOD.buildings.filter(b=>FOOTPRINTS[b.id]&&SITE_STATUS[b.id]==='construction');
 assert.deepEqual(sites.map(b=>b.id).sort(),
  ['1222816987','1348780535','1482331510','1484758309','1549379005','1551634603']);
 for(const b of sites)assert.equal(b.tags.building,'construction');
});

test('the Grigor Heba entry stays fixed and the Komuna block retains its archived height',()=>{
 const grigor=FOOTPRINTS['533358711'];
 assert.equal(grigor.version,2);
 assert.deepEqual(grigor.to.slice(12,14),grigor.from.slice(12,14));
 assert.deepEqual(grigor.to.slice(44,47),[[-690.64,1262.52],[-692.52,1259.49],[-693.5,1253.8]]);
 const block=NEIGHBOURHOOD.buildings.find(b=>b.id==='1184098659');
 assert.equal(block.footprintVersion,8);
 assert.equal(block.p.length,9);
 assert.equal(block.tags.building,'construction');
 assert.equal(SITE_STATUS[block.id],'apartments');
 assert.equal(block.h,3.2);
});

test('both worlds, their collision geometry, racing and streamed regional meshes use the reviewed outlines once',()=>{
 assert.equal(ids.length,117);
 for(const rows of [WORLD.buildings,november.buildings,racing.buildings,collisionSolids,novemberSolids,NEIGHBOURHOOD.buildings]){
  const covered=rows.filter(b=>FOOTPRINTS[b.id]);
  const expected=rows===NEIGHBOURHOOD.buildings?109:117;
  assert.equal(covered.length,expected);
  assert.equal(new Set(covered.map(b=>b.id)).size,expected);
  for(const b of covered){
   assert.deepEqual(b.p,FOOTPRINTS[b.id].to,b.id);
   assert.equal(b.footprintVersion,FOOTPRINTS[b.id].version,b.id);
  }
 }
});

test('the reviewed outlines triangulate without gaps and clear adjoining solids, road surfaces and race ribbons',()=>{
 const caps=roadBendCaps(WORLD.roads);
 const surfaces=[
  ...WORLD.roads.filter(r=>!r.bridge&&!r.tunnel).map(r=>roadRing(r,r.w+.04,.1,caps)),
  ...URBAN_RACE_ROUTES.flatMap(({points:p})=>p.map((a,i)=>roadRing({a,b:p[(i+1)%p.length]},30,15)))
 ].filter(Boolean);
 const roads=spatialIndex(surfaces,bounds);
 const solids=spatialIndex(collisionSolids,b=>bounds(b.p));
 for(const id of ids){
  const {to:p,from}=FOOTPRINTS[id];
  assert.ok(signedArea(p)*signedArea(from)>0,id);
  const triangles=ShapeUtils.triangulateShape(p.map(([x,z])=>new Vector2(x,z)),[]);
  const built=triangles.reduce((sum,face)=>sum+area(face.map(i=>p[i])),0);
  assert.ok(Math.abs(built-area(p))<1e-5,id);
  const [x,z,u,v]=bounds(p),near=[(x+u)/2,(z+v)/2,Math.max(u-x,v-z)/2];
  const clear=(other,name)=>{
   const [l,t,r,b]=bounds(other[0]);
   if(r<=x||b<=z||l>=u||t>=v)return;
   const parts=clip.intersection([p],other);
   for(const [outer] of parts)assert.ok(area(outer)<1e-6,id+' intersects '+name);
  };
  for(const other of solids(...near))if(other.id!==id)clear(rings(other),other.id);
  for(const road of roads(...near))clear([road],'road');
 }
});
