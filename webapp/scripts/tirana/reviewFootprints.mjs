// Offline only. Only compare source components with existing shells at exactly
// the same ID. Reject neighbours that would move ground treatment or access.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import clipping from 'polygon-clipping';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {EAST} from '../../src/games/tirana-east/data.mjs';
import {STREET_LIFE} from '../../src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../../src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../../src/games/tirana-street-life/districtShops.mjs';
import {HERO_IDS} from '../../src/games/tirana-neighbourhood/assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../../src/games/tirana-city-completion/buildingRegistry.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../../src/games/tiranastreets/shared/rooftopSiteConfig.mjs';
import {REFERENCE_BUILDINGS} from '../../src/games/tirana-city-source/profiles.mjs';
import {REVIEWED_BUILDING_HEIGHTS} from '../../src/games/tirana-city-source/reviewedBuildingHeights.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';
import {CANOPY_TREES} from '../../src/games/tirana-street-life/canopyRegistry.mjs';
import {CITY_COMPLETION} from '../../src/games/tirana-city-completion/data.mjs';
import {BUS_STOPS} from '../../src/games/tirana-street-life/transitData.mjs';
import {LAMPS} from '../../src/games/tirana-environment/urbanLampRegistry.mjs';
import {URBAN_RACE_ROUTES} from '../../src/games/kartroyale/urban-race-routes.mjs';
import {spatialIndex,distance,inside,hash} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {roadRing,roadBendCaps,signedArea,bounds} from '../../src/games/tirana-environment/roadSurfaceCore.mjs';

import {compareArea,rings} from './areaIdentity.mjs';
import {FOOTPRINTS} from '../../src/games/tirana-city-source/reviewedFootprintData.mjs';
import {BUSINESS_SITES} from '../../src/games/tirana-city-source/businessSites.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../../src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {PLAYABLE_FOYERS} from '../../src/games/tirana-neighbourhood/playableFoyers.mjs';
import {CITY_SOURCE} from '../../src/games/tirana-city-source/sourceData.mjs';
import {QUARTER} from '../../src/games/tirana-tabakeve/quarterData.mjs';
import {SITE_STATUS} from '../../src/games/tirana-neighbourhood/constructionStatusData.mjs';
import {CLIPPED_WALL_PANELS} from '../../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from '../../src/games/tirana-environment/mappedResidentialReturnData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {wallSegmentDistance} from '../../src/games/tirana-environment/perimeterWallCore.mjs';
import {pointInUrbanBounds} from '../../src/games/tiranastreets/shared/urbanBounds.mjs';

const source=JSON.parse(readFileSync(process.argv[2]));

const area=polygon=>polygon.reduce((s,ring,i)=>s+(i?-1:1)*Math.abs(signedArea(ring)),0);
const overlap=(a,b)=>clipping.intersection(a,b).reduce((s,p)=>s+area(p),0);
// The two new procedural yards were generated from the corrected shapes.
// They cannot be prior owners of those same edits. Check every panel below,
// including the new plots, against the updated shell geometry.
const regeneratedYards=new Set(['1307739956','1345208440']);
const yards=new Set(RESIDENTIAL_YARD_ROWS.map(r=>r[7]));
const shops=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...ARTERIAL_FRONTAGES,
 ...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts,...EAST.storefronts];
// These four hosts have revised walls away from their businesses. Preserve
// the exact directed edge supporting each tenant, not merely its midpoint.
const stableFrontages=new Set(['369730249','534559998','824830862','1227695392']);
const namedSites=new Map([
 ['909192284','Tirana Vertical Forest'],['474595616','Siri']
]);
function keepsFrontages(id,from,to){
 const sites=shops.filter(site=>String(site.buildingId)===id);
 const nearest=(ring,x,z)=>ring.map((a,i)=>{
  const b=ring[(i+1)%ring.length];
  return {a,b,d:distance([x,z],a,b)};
 }).sort((a,b)=>a.d-b.d)[0];
 const same=([x,z],[u,v])=>x===u&&z===v;
 const forward=signedArea(from)*signedArea(to)>0;
 const oriented=forward?to:[...to].reverse();
 const edges=ring=>ring.map((a,i)=>[a,ring[(i+1)%ring.length]]);
 const old=edges(from),updated=edges(oriented);
 const absent=other=>([a,b])=>!other.some(([u,v])=>same(a,u)&&same(b,v));
 const moved=[...old.filter(absent(updated)),...updated.filter(absent(old))];
 return sites.length>0&&sites.every(({x,z,width})=>{
  const a=nearest(from,x,z), b=nearest(oriented,x,z);
  return a.d<.5&&same(a.a,b.a)&&same(a.b,b.b)&&
   moved.every(([u,v])=>distance([x,z],u,v)>width/2+1);
 });
}
const hosts=new Set([...shops.map(f=>f.buildingId).filter(id=>!stableFrontages.has(String(id))),...HERO_IDS,...COMPLETED_BUILDING_IDS,
 ...DEDICATED_ACCESS_BUILDING_IDS,...PLAYABLE_FOYERS.keys(),...Object.keys(NEIGHBOURHOOD_REFERENCE_PROFILES),
 ...NEIGHBOURHOOD.places.map(p=>p.buildingId),...Object.keys(REFERENCE_BUILDINGS)].map(String));
// Additional ID-indexed TS façade treatments pin entrances to numbered
// edges, even where the storefront registry is empty.
for(const file of ['housingEntranceSites.ts','CivicExteriorSites.ts']){
 const src=readFileSync(new URL('../../src/games/tirana-city-source/'+file,import.meta.url),'utf8');
 // Only the west corner of the Grigor Heba block changes. Keep the
 // protected entrance and both grille bays on the same directed edge.
 const unreviewed=file==='housingEntranceSites.ts'?src.replace('["533358711",12,1,0,2]',''):src;
 for(const match of unreviewed.matchAll(/["'](\d{6,})["']/g))hosts.add(match[1]);
}
for(const b of QUARTER.buildings)hosts.add(String(b.id));
// The two changed edges of the Olia Residence shell are on the other
// side of the building from the unchanged sign bay (tested independently).
for(const site of BUSINESS_SITES.sites){
 if(site.id!=='business/node/11638953393:1174102242')hosts.add(String(site.buildingId));
}
const coreTags=new Map(CITY_SOURCE.buildings.map(r=>[r.id,r.tags]));
// Undo only approved replacements when auditing the original archived shapes.
const buildings=WORLD.buildings.map(b=>b.footprintVersion?{...b,p:FOOTPRINTS[b.id].from}:b);
const blocks=spatialIndex(buildings,b=>bounds(b.p));
const caps=roadBendCaps(WORLD.roads);
const roads=spatialIndex(WORLD.roads.filter(r=>!r.tunnel&&!r.bridge).map(r=>roadRing(r,r.w+.04,.1,caps)).filter(Boolean),bounds);
const routes=spatialIndex(URBAN_RACE_ROUTES.flatMap(({points:p})=>p.map((a,i)=>roadRing({a,b:p[(i+1)%p.length]},30,15))).filter(Boolean),bounds);
const reserves=spatialIndex([...WORLD.parks,...WORLD.areas,...WORLD.water.filter(Array.isArray),
 ...WORLD.waterAreas.flatMap(a=>a.polygons.map(p=>p.outer))].map(p=>p.p||p).filter(Array.isArray),bounds);
const fixtures=spatialIndex([...CANOPY_TREES,...CITY_COMPLETION.trees,...BUS_STOPS,...LAMPS,
 ...shops.map(p=>({...p,shopHost:String(p.buildingId),pad:Number(p.width)/2+1||5}))].filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)),
 ({x,z,pad=1})=>[x-pad,z-pad,x+pad,z+pad]);
const panels=[...CLIPPED_WALL_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,...RESIDENTIAL_RETURN_PANELS,
 ...RESIDENTIAL_FRONTAGE_PANELS,...ORDINARY_BOUNDARY_PANELS];
const walls=spatialIndex([...panels.map(([,,x,z,u,v])=>[[x,z],[u,v]]),
 ...RESIDENTIAL_YARD_ROWS.map(([x,z,u,v])=>[[x,z],[u,v]])],bounds);
const safety=([a,b],p)=>inside(...a,p)||inside(...b,p)||
 p.some((c,i)=>wallSegmentDistance(a,b,c,p[(i+1)%p.length])<.45);
function orderedRing(p,from){
 const ring=signedArea(p)*signedArea(from)>0?p:[...p].reverse();
 const first=ring.findIndex(([x,z])=>x===from[0][0]&&z===from[0][1]);
 return first>0?[...ring.slice(first),...ring.slice(0,first)]:ring;
}
// A later height review can depend on a previously approved outline. In
// that case replay only the identical version and ordered centimetre ring.
function keepsElevation(b,p,version){
 const approved=FOOTPRINTS[b.id],height=REVIEWED_BUILDING_HEIGHTS[b.id];
 if(!approved||b.footprintVersion!==version||approved.version!==version||
    height?.version!==version||height.cm?.length!==p.length*2||approved.to.length!==p.length)return false;
 return orderedRing(p,b.p).every(([x,z],i)=>
  x===approved.to[i][0]&&z===approved.to[i][1]&&
  Math.round(x*100)===height.cm[i*2]&&Math.round(z*100)===height.cm[i*2+1]);
}
const results=[],pending=new Map(), accepted={};
for(const b of buildings){
 const id=String(b.id);
 if(!source[id]||source[id][1].length!==1)continue;
 const [tags,[polygon],version]=source[id];
 const [p,...holes]=polygon;
 if(!p.every(q=>pointInUrbanBounds(q)))continue;
 const match=compareArea(polygon,b);
 if(match==='exact')continue;
 const [l,t,r,u]=bounds(p), args=[(l+r)/2,(t+u)/2,Math.max(r-l,u-t)/2];
 const covered=overlap(polygon,rings(b));
 const score=covered/Math.max(area(polygon),area(rings(b)));
 const row={id,version,region:b.neighbourhood?'urban':'centre',score:Math.round(score*1000)/1000,
  delta:Math.round((area(polygon)+area(rings(b))-2*covered)*100)/100};
 results.push(row);
 function check(){
  if(match==='precision')return 'precision';
  if(b.name&&(namedSites.get(id)!==b.name||tags.name!==b.name))return 'host';
  if(id==='533358711'&&(![0,12,13].every(i=>p[i]?.[0]===b.p[i][0]&&p[i]?.[1]===b.p[i][1])||
     signedArea(p)*signedArea(b.p)<=0))return 'host';
  if(stableFrontages.has(id)&&!keepsFrontages(id,b.p,p))return 'host';
  if((b.originalHeight||REVIEWED_BUILDING_HEIGHTS[id])&&!keepsElevation(b,p,version))return 'host';
  if(b.part||b.special||b.minHeight||tags['building:part']||tags.min_height||tags['building:min_level']||b.polygons||hosts.has(id))return 'host';
  if(yards.has(hash(id))&&!regeneratedYards.has(id))return 'yard';
  if(holes.length||b.holes?.length)return 'holes';
  if(tags.building==='construction'&&SITE_STATUS[id]!=='construction')return 'type';
  if(!['yes','house','apartments','residential','commercial','construction','hospital','retail'].includes(tags.building))return 'type';
  const archived=b.tags??coreTags.get('way/'+id);
  if(!archived||['building:levels','height'].some(k=>archived[k]!==tags[k]))return 'tags';
  if(archived.building!==tags.building&&!(archived.building==='construction'&&SITE_STATUS[id]===tags.building))return 'tags';
  if(!Number.isFinite(score)||score<.6||area(polygon)<10)return 'extent';
  if(walls(args[0],args[1],args[2]+1).some(line=>safety(line,p)))return 'wall';
  if(roads(...args).some(q=>overlap(polygon,[q])>1e-6))return 'road';
  if(routes(...args).some(q=>overlap(polygon,[q])>1e-6))return 'race';
  if(reserves(...args).some(q=>overlap(polygon,[q])>1e-6))return 'reserve';
  if(fixtures(...args).some(({x,z,pad=.4,shopHost})=>{
   if(shopHost===id&&stableFrontages.has(id))return false;
   return inside(x,z,p)||p.some((a,i)=>distance([x,z],a,p[(i+1)%p.length])<pad);
  }))return 'fixture';
  const neighbours=blocks(...args).filter(other=>other!==b&&overlap(polygon,rings(other))>1e-6).map(other=>other.id);
  pending.set(id,{id,neighbours,row,version,from:b.p,p});
  return 'eligible';
 }
 row.category=check();
}
for(let progress=true;progress;){
 progress=false;
 for(const [id,{row,neighbours,p}] of pending){
  if(neighbours.some(other=>!pending.has(other)||overlap([p],[pending.get(other).p])>1e-6)){
   pending.delete(id);row.category='neighbour';progress=true;
  }
 }
}
for(const [id,{version,p,from}] of pending){
 for(const other of Object.values(accepted))assert.ok(overlap([p],[other.to])<1e-6,id);
 const to=orderedRing(p,from);
 accepted[id]={version,from,to};
}
const file=new URL('../../src/games/tirana-city-source/reviewedFootprintData.mjs',import.meta.url);
if(process.argv.includes('--write')){
 assert.ok(Object.keys(accepted).length,'Empty or incompatible source extract');
 const body=Object.entries(accepted).map(([id,data])=>' '+JSON.stringify(id)+':'+JSON.stringify(data)).join(',\n');
 writeFileSync(file,'// Generated by scripts/tirana/reviewFootprints.mjs. © OpenStreetMap contributors, ODbL 1.0.\n'+
  'export const FOOTPRINTS={\n'+body+'\n};\n');
}else assert.deepEqual(accepted,FOOTPRINTS);
console.log(JSON.stringify({results,accepted}));
