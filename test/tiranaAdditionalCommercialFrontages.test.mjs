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

test('the retained map is audited citywide and only defensible source names are mounted',()=>{
 const existing=[...BUSINESS_SIGNS,...NEIGHBOURHOOD.storefronts,...STREET_LIFE.storefronts];
 const sourceId=r=>r.source?.match(/\/(node|way|relation)\/\d+$/)?.[0].slice(1)??r.id?.match(/^(node|way|relation)\/\d+/)?.[0];
 const ids=new Set(existing.map(sourceId).filter(Boolean));
 const map=new Map(WORLD.buildings.map(b=>[String(b.id),b]));
 const mountedByHost=new Map();
 const counts={};
 for(const site of sites){
  const id=sourceId(site);
  assert.ok(id&&!ids.has(id),site.id);ids.add(id);
  assert(pointInUrbanBounds(site,4),site.id);
  assert(site.name.trim()&&site.shallowMount);
  const building=map.get(site.buildingId);
  assert.ok(building);
  // The archived bay on 404972899 predates the 17-level height correction.
  assert.equal(site.hostHeight,building.id==='404972899'?building.originalHeight:building.h);
  assert.ok(site.hostHeight<=building.h);
  const face=facadeEdges(building.p).find(e=>segmentDistance(site.x,site.z,e.a,e.b)<.135&&Math.cos(e.yaw-site.yaw)>.999);
  assert(face&&site.width<face.length,site.id);
  for(const q of mountedByHost.get(site.buildingId)||[]){
   const dx=q.x-site.x,dz=q.z-site.z;
   if(Math.cos(q.yaw-site.yaw)<.999||Math.abs(dx*face.nx+dz*face.nz)>.02)continue;
   assert.ok(Math.abs(dx*face.ux+dz*face.uz)>=(q.width+site.width)/2+.25,site.id+' '+q.id);
  }
  if(!mountedByHost.has(site.buildingId))mountedByHost.set(site.buildingId,[]);
  mountedByHost.get(site.buildingId).push(site);
  const model=buildStreetModel(site,'storefront');
  assert.equal(model.signs[0].text,site.name);
  assert.ok(model.parts.every(p=>p.p[2]+p.s[2]/2<.42),site.id);
  counts[site.kind]=(counts[site.kind]||0)+1;
 }
 assert.ok(sites.length>650&&source.totals.named>4500&&source.coveredGridCells>60);
 assert.equal(source.totals.mounted,sites.length);
 assert.equal(source.totals.named,source.totals.mounted+source.totals.existing+source.totals.noHost+source.totals.noFrontage+source.totals.duplicate);
 assert.equal(source.license,'ODbL-1.0');
 for(const [k,v] of Object.entries(source.coverage))assert.equal(v.mounted,counts[k]||0,k);
 for(const category of ['cafe','restaurant','office_government','bakery','hairdresser','car_wash','mobile_phone','kiosk','pharmacy','supermarket'])assert.ok(counts[category],category);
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

test('area expansion tracks separately named categories and estimated hosts',()=>{
 const added=sites.filter(s=>s.placementMatch),estimate=added.filter(s=>s.placementMatch==='estimated-adjacent-footprint');
 assert.equal(sites.length,source.totals.mounted);
 assert.equal(added.length,source.recovery.addedCategories+source.recovery.recoveredExistingCategories);
 assert.equal(estimate.length,source.recovery.adjacentMount);
 assert.ok(added.length>=220&&source.coveredGridCells>=70);
 assert.ok(added.some(s=>s.kind==='telecommunication'));
 assert.ok(added.some(s=>s.kind==='car_parts'));
 assert.ok(added.some(s=>s.kind==='fitness_centre'));
 const buildings=new Map(WORLD.buildings.map(b=>[String(b.id),b]));
 for(const s of estimate){
  assert.match(s.source,/\/node\//);
  assert.match(s.placementAccuracy,/unverified exterior placement/);
  const edges=facadeEdges(buildings.get(s.buildingId).p);
  const nearest=Math.min(...edges.map(e=>segmentDistance(...s.point,e.a,e.b)));
  const slot=edges.find(e=>segmentDistance(s.x,s.z,e.a,e.b)<.135&&Math.cos(e.yaw-s.yaw)>.999);
  assert.ok(nearest<=2.801&&slot&&segmentDistance(...s.point,slot.a,slot.b)<=4.501,s.id);
 }
});
