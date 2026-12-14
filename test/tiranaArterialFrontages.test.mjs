import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {EAST} from '../webapp/src/games/tirana-east/data.mjs';
import {BUSINESS_SIGNS} from '../webapp/src/games/tirana-city-source/businessSignRegistry.mjs';
import {ARTERIAL_FRONTAGES as S,ARTERIAL_FRONTAGE_SUMMARY as counts,ARTERIAL_FRONTAGE_HOSTS as hostIds} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {arterialFrontageModel} from '../webapp/src/games/tirana-street-life/arterialFrontageModel.mjs';
import {facadeEdges,segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {bounds,inside,spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import {facadeSites} from '../webapp/src/games/tirana-region/facadeCore.mjs';

test('572 physical frontage candidates are source-backed, unowned and spread across major corridors',()=>{
 const id=site=>site.source?.match(/openstreetmap\.org\/((?:node|way|relation)\/\d+)$/)?.[1]??site.id;
 const owned=new Set([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...NEIGHBOURHOOD.storefronts,...EAST.storefronts,...BUSINESS_SIGNS].map(id));
 assert.equal(S.length,572);assert.equal(counts.mounted,S.length);
 assert.equal(S.filter(s=>s.name).length,302);
 assert.equal(S.filter(s=>s.corner).length,81);
 assert.equal(new Set(S.map(s=>s.street)).size,134);
 assert.equal(new Set(S.map(s=>Math.floor(s.x/500)+':'+Math.floor(s.z/500))).size,112);
 for(const s of S){
  assert.ok(!owned.has(id(s)),s.id);owned.add(id(s));
  assert.equal(s.id,'arterial/'+id(s));
  assert.match(s.source,/^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/);
  assert.ok(pointInUrbanBounds(s,4));
 }
});

test('every new bay is confirmed on the canonical host, clear of nearby roads and other footprints',()=>{
 const buildings=new Map(WORLD.buildings.map(b=>[String(b.id),b]));
 const nearBuildings=spatialIndex(WORLD.buildings.filter(b=>!b.parentBuildingId&&!b.part&&b.p?.length>=3&&b.p.flat().every(Number.isFinite)),b=>bounds(b.p),48);
 const roads=spatialIndex(WORLD.roads.filter(r=>!r.bridge&&!r.tunnel&&!r.walk&&Number.isFinite(r.w)&&!(r.layer>0)),r=>bounds([r.a,r.b]),55);
 const main=r=>r.name&&(['primary','secondary','tertiary','trunk'].includes(r.highway)||(!r.highway&&r.w>=7.4));
 for(const s of S){
  const b=buildings.get(s.buildingId);
  assert.ok(b&&s.hostSource===(b.source??null)&&b.h>=3.05,s.id);
  const edge=facadeEdges(b.p).find(e=>Math.cos(s.yaw-e.yaw)>.9999&&segmentDistance(s.x,s.z,e.a,e.b)<.132);
  assert.ok(edge,s.id);
  const u=(s.x-edge.a[0])*edge.ux+(s.z-edge.a[1])*edge.uz;
  assert.ok(u>=s.width/2+.218&&u<=edge.length-s.width/2-.218,s.id);
  const near=roads(s.x,s.z,37),neighbors=nearBuildings(s.x,s.z,8);
  assert.ok(near.some(r=>main(r)&&segmentDistance(s.x,s.z,r.a,r.b)<r.w/2+22.002),s.id);
  assert.ok(near.some(r=>r.name===s.street&&segmentDistance(s.x+edge.nx*2,s.z+edge.nz*2,r.a,r.b)<segmentDistance(s.x,s.z,r.a,r.b)-.898),s.id);
  if(s.corner){
   const nearCorner=near.filter(r=>r.name&&r.name!==s.street);
   assert.ok(nearCorner.some(r=>[r.a,r.b].some(e=>Math.hypot(e[0]-s.x,e[1]-s.z)<17.003&&
     near.some(q=>q.name===s.street&&segmentDistance(...e,q.a,q.b)<1.801))),s.id);
  }
  for(const k of [-.48,-.24,0,.24,.48]){
   const x=s.x+edge.ux*s.width*k+edge.nx*.38,z=s.z+edge.uz*s.width*k+edge.nz*.38;
   assert.ok(!near.some(r=>segmentDistance(x,z,r.a,r.b)<r.w/2+.558),s.id);
   assert.ok(!neighbors.some(o=>o!==b&&inside(x,z,o.p,o.holes||[])),s.id);
  }
 }
});

test('anonymous sites never acquire branding; authentic labels retain a bounded physical insert',()=>{
 for(const s of S){
  const m=arterialFrontageModel(s);
  assert.equal(m.signs.length,s.name?1:0);
  if(s.name){assert.equal(m.signs[0].text,s.name);assert.ok(m.signs[0].plain);}
  assert.equal(m.type,'arterial-storefront');
  assert.ok(m.parts.length<=24&&m.parts.every(p=>p.shape==='box'&&p.p[2]+p.s[2]/2<=.15&&Math.abs(p.p[0])+p.s[0]/2<=s.width/2));
 }
});

test('existing generic fiction does not compete with narrower source-backed shop fronts',()=>{
 assert.equal(hostIds.size,new Set(S.map(s=>s.buildingId)).size);
 const sites=facadeSites(WORLD);
 assert.ok(sites.length>0);
 assert.ok(sites.every(s=>!hostIds.has(s.id)));
 const source=readFileSync(new URL('../webapp/src/games/tirana-street-life/StreetLifeLayer.ts',import.meta.url),'utf8');
 assert.match(source,/data===STREET_LIFE&&!tradesOnly&&!this\.labelsOnly\?reviewedRetailSites\(ARTERIAL_FRONTAGES\.concat\(LOCAL_SHOPS\)\)/);
 assert.match(source,/\.filter\(s=>pointInUrbanBounds\(s,4\)&&\(!blocked\|\|!blocked\(s\.x,s\.z,Math\.max\(4,s\.width\)\)\)\)\s+\.map\(s=>\{\s+const model:Model=arterialFrontageModel\(s\);\s+model\.cover=awningPlan\(model,s\);\s+finishShop\(s,model\);\s+return model;/);
 assert.match(source,/nearArterial\(viewer,battery\?76:145,battery\?4:12\)/);
});
