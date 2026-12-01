import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import {BUSINESS_SIGNS} from '../webapp/src/games/tirana-city-source/businessSignRegistry.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES as sites,COMMERCIAL_FRONTAGE_SOURCE as source} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {facadeEdges,segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';

test('new named sites preserve provenance, one owner per building, and use real public-facing footprint edges',()=>{
 const occupied=new Set([...BUSINESS_SIGNS,...NEIGHBOURHOOD.storefronts,...STREET_LIFE.storefronts].map(s=>String(s.buildingId)));
 const map=new Map(WORLD.buildings.map(b=>[String(b.id),b]));
 const counts={};
 for(const site of sites){
  assert(!occupied.has(site.buildingId),site.id);occupied.add(site.buildingId);
  assert.match(site.source,/^https:\/\/www\.openstreetmap\.org\/(node|way)\/\d+$/);
  assert(pointInUrbanBounds(site,4),site.id);
  assert(site.name.trim()&&site.street.trim());
  const building=map.get(site.buildingId);
  assert(building&&site.hostHeight===building.h);
  const face=facadeEdges(building.p).find(e=>segmentDistance(site.x,site.z,e.a,e.b)<.175&&Math.cos(e.yaw-site.yaw)>.999);
  assert(face&&site.width<face.length,site.id);
  counts[site.kind]=(counts[site.kind]||0)+1;
 }
 assert.equal(sites.length,52);
 assert.equal(source.license,'ODbL-1.0');
 for(const [k,v] of Object.entries(source.coverage))assert.equal(v.mounted,counts[k]||0,k);
 assert.equal(counts.car_wash,9);assert.equal(counts.mobile_phone,7);assert.equal(counts.kiosk,undefined);
});
test('visually distinguish mapped wash portals without an invented blocking wall or logo',()=>{
 for(const site of sites.filter(s=>s.kind==='car_wash')){
  const model=buildStreetModel(site,'storefront');
  assert.equal(model.signs[0].caption,'LAVAZH');assert.equal(model.signs[0].text,site.name);
  assert.equal(model.signs[0].plain,true);
  assert.ok(model.parts.every(p=>p.p[2]+p.s[2]/2<.26));
  assert.ok(model.parts.every(p=>Math.abs(p.p[0])>site.width*.40||p.p[1]>1.9));
 }
});
test('the new named places are mounted once through the shared central renderer and still receive track exclusion',()=>{
 const layer=readFileSync(new URL('../webapp/src/games/tirana-street-life/StreetLifeLayer.ts',import.meta.url),'utf8');
 assert.match(layer,/tradesOnly\|\|labelsOnly\?data\.storefronts:\[\.\.\.data\.storefronts,\.\.\.ADDITIONAL_COMMERCIAL_FRONTAGES\]/);
 assert.match(layer,/blocked\(s\.x,s\.z,Math\.max\(4,/);
});
