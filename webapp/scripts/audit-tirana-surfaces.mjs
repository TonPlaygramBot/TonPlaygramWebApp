// Offline census of the two live world adapters, before frustum and mesh clipping.
// Run with Node 24 from the repository root. No downloaded or generated inputs.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {isDeepStrictEqual} from 'node:util';
import {WORLD as city} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../src/games/kartroyale/racingWorld.mjs';
import {WORLD as core} from '../src/games/tiranastreets/shared/centralWorld.mjs';
import {NEIGHBOURHOOD as region} from '../src/games/tirana-neighbourhood/data.mjs';
import {EAST as east} from '../src/games/tirana-east/data.mjs';
import {HERO_IDS} from '../src/games/tirana-neighbourhood/assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../src/games/tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../src/games/tiranastreets/shared/rooftopSiteConfig.mjs';
import {ECONOMY_BUILDING_IDS} from '../src/games/tiranastreets-november/street-career/cityEconomyDefinitions.mjs';
import {REFERENCE_BUILDINGS} from '../src/games/tirana-city-source/profiles.mjs';
import {LANDMARK_REPLACED_IDS} from '../src/games/tirana-city-source/landmarkCatalog.mjs';
import {ROCK_REPLACEMENT_IDS} from '../src/games/tirana-landmarks/skanderbegBuilding.mjs';
import {resolveNativeLandmarks} from '../src/games/tirana-landmarks/nativeLocations.mjs';
import {FUEL_CANOPY_IDS} from '../src/games/tirana-street-life/fuelCollision.mjs';
import {districtFinish} from '../src/games/tirana-neighbourhood/districtBuildingPalette.mjs';
import {cityFacadeCharacter} from '../src/games/tirana-neighbourhood/districtFacadeCharacter.mjs';
import {kodraPlasterWall} from '../src/games/tirana-neighbourhood/kodraPriftit.mjs';
import {resolveExterior} from '../src/games/tirana-neighbourhood/buildingAppearance.ts';
import {reviewedSurface,streetSurfaceStyle} from '../src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import {asphaltFinish,streetWearBands} from '../src/games/tirana-environment/asphaltWear.mjs';
import {pavementFinish} from '../src/games/tirana-environment/pavementFinish.mjs';

// The browser bundler infers .ts for the three shader snippets in this module.
// Scope the resolver to this single import to exercise the production selectors.
const selectors=new URL('../src/games/tirana-neighbourhood/facadePhotomaterials.ts',import.meta.url);
const hook=registerHooks({resolve(id,context,next){
  if(context.parentURL===selectors.href&&/^\.\/\w+$/.test(id))id+='.ts';
  return next(id,context);
}});
const {cityBuildingFacadeClass,sourceSurfaceClass,CITY_FACADE_HILLSIDE_PLASTER}=
  await import(selectors.href).finally(()=>hook.deregister());

const sharedLayers=['bounds','origin','buildings','roads','areas','parks','water','waterAreas'];
for(const key of sharedLayers){
  assert.ok(isDeepStrictEqual(city[key],racing[key]),'World adapters differ on '+key);
}
const count=(m,k)=>{m[k]=(m[k]??0)+1;};
const totals=()=>({buildings:0,wallTagged:0,roads:0,surfaceTagged:0,ground:0,finishZero:0});
const all=totals(),zones={};
const roads={raw:{},effective:{},reviewed:0,drive:{},walk:{},wearBands:0,kavajes:totals()};
const samples=[...region.districts,...east.districts,
  {name:'Kavajës camera',point:[-726.1,-41.5]},
  {name:'Astir camera',point:[-3010.17,-774.6]}].map(({id,name,point})=>({id,name,point,...totals()}));
const sampleRadius=250;
function add(points,id,{building,tagged,ground,zero,street}){
  let x=0,z=0;
  for(const p of points){x+=p[0];z+=p[1];}
  x/=points.length;z/=points.length;
  assert.ok(Number.isFinite(x)&&Number.isFinite(z),'Invalid map position');
  function mark(row){
    if(building){row.buildings++;if(tagged)row.wallTagged++;}
    else {row.roads++;if(tagged)row.surfaceTagged++;if(ground)row.ground++;if(zero)row.finishZero++;}
  }
  mark(all);
  if(street==='Rruga e Kavajës')mark(roads.kavajes);
  // Apply the same spatial partition to road midpoints for comparison only.
  const {zone}=districtFinish(points,id);
  mark(zones[zone]??=totals());
  for(const s of samples)if((s.point[0]-x)**2+(s.point[1]-z)**2<=sampleRadius**2)mark(s);
}

const central={tirana27:0,racing:0,both:0,tirana27Slots:{},tirana27Dedicated:0,tirana27Only:[],racingOnly:[]};
const native=new Set(resolveNativeLandmarks(racing).landmarks.map(l=>String(l.buildingId)));
const streamed=new Set(region.buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)
  &&!NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]&&!DEDICATED_ACCESS_BUILDING_IDS.has(String(b.id))).map(b=>b.id));
const buildings={parts:0,rawWall:{},rawRoof:{},streamed:streamed.size,wallClass:{},roofClass:{},character:{},central};
for(const b of city.buildings){
  const material=b.tags?.['building:material'];
  count(buildings.rawWall,material||'unspecified');
  count(buildings.rawRoof,b.tags?.['roof:material']||'unspecified');
  if(b.part)buildings.parts++;
  add(b.p,b.id,{building:true,tagged:!!material});
  if(streamed.has(b.id)){
    const resolved=resolveExterior(b);
    const wall=sourceSurfaceClass(resolved)||(kodraPlasterWall(resolved)?CITY_FACADE_HILLSIDE_PLASTER:cityBuildingFacadeClass(resolved));
    count(buildings.wallClass,wall);
    count(buildings.roofClass,sourceSurfaceClass(resolved,true));
    count(buildings.character,cityFacadeCharacter(resolved)?.id??'none');
  }
  // Generic central shell filters in cityBaseRenderer.buildBlocks and FpsCity.buildings.
  const id=String(b.id);
  if(b.neighbourhood||ROCK_REPLACEMENT_IDS.has(id)||REFERENCE_BUILDINGS[id]||
     LANDMARK_REPLACED_IDS.has(id)||FUEL_CANOPY_IDS.has(id))continue;
  if(!b.special){
    central.tirana27++;
    if(ECONOMY_BUILDING_IDS.has(id))central.tirana27Dedicated++;
    else count(central.tirana27Slots,Number(id)%8);
    if(native.has(id))central.tirana27Only.push(id);
  }else if(!native.has(id))central.racingOnly.push(id);
  if(!native.has(id))central.racing++;
  if(!b.special&&!native.has(id))central.both++;
}
const labels=new Set(),segments=new Set(),cells=new Set();
for(const source of city.roads){
  const r=reviewedSurface(source),surface=r.tags?.surface??r.surface;
  const {a,b}=r;
  const ends=a[0]<b[0]||a[0]===b[0]&&a[1]<b[1]?[a,b]:[b,a];
  segments.add(JSON.stringify([...ends,Number(r.layer)||0,!!r.bridge,!!r.tunnel]));
  cells.add([Math.floor((a[0]+b[0])/1000),Math.floor((a[1]+b[1])/1000)].join(','));
  if(r.name?.trim())labels.add(r.name.normalize('NFC').trim());
  count(roads.raw,source.tags?.surface??source.surface??'unspecified');
  count(roads.effective,surface||'unspecified');
  if(r.reviewedSurface)roads.reviewed++;
  const ground=!r.bridge&&!r.tunnel&&r.w>0;
  let finish;
  if(ground){
    const style=streetSurfaceStyle(r);
    finish=r.walk?pavementFinish(r,style):asphaltFinish(r,style);
    count(r.walk?roads.walk:roads.drive,finish);
    if(!r.walk&&streetWearBands(r,style))roads.wearBands++;
  }
  add(ends,r.id,{tagged:!!surface,ground,zero:finish===0,street:r.name});
}

// MappedNeighbourhood skips polygons wholly inside the central rectangle.
const covers={};
const [xmin,zmin,xmax,zmax]=core.bounds;
for(const {p,tags} of region.polygonFeatures){
  const central=p.every(([x,z])=>x>=xmin&&x<=xmax&&z>=zmin&&z<=zmax);
  const kind=central?'centralSkip':tags.man_made==='reservoir_covered'?'coveredReservoir':
    tags.leisure==='pitch'?'pitch':tags.amenity==='marketplace'?'marketplace':'other';
  count(covers,kind);
}
const sum=m=>Object.values(m).reduce((a,b)=>a+b,0);
for(const field of Object.keys(all))assert.equal(Object.values(zones).reduce((s,z)=>s+z[field],0),all[field]);
assert.equal(sum(central.tirana27Slots)+central.tirana27Dedicated,central.tirana27);
assert.equal(sum(buildings.wallClass),streamed.size);
assert.equal(sum(covers),region.polygonFeatures.length);
assert.equal(new Set(city.buildings.map(b=>b.id)).size,all.buildings);
assert.equal(sum(roads.walk)+sum(roads.drive),all.ground);
const regionRoads=new Set(region.roads),eastRoads=new Set(east.roads);
const inventory={
  origin:city.origin,bounds:city.bounds,sharedLayers,all,
  uniqueSegments:segments.size,streetLabels:labels.size,occupied500mCells:cells.size,
  core:{buildings:core.buildings.length,roads:core.roads.length},
  region:{...region.playableCoverage,addedRoads:city.roads.filter(r=>regionRoads.has(r)).length},
  east:{...east.playableCoverage,addedRoads:city.roads.filter(r=>eastRoads.has(r)).length},
  extraBuildings:city.buildings.length-core.buildings.length-region.buildings.length-east.buildings.length,
  districts:region.districts.length+east.districts.length,polygonFeatures:region.polygonFeatures.length,covers,
  parks:city.parks.length,plazas:city.areas.length,water:city.water.length,waterAreas:city.waterAreas.length
};
console.log(JSON.stringify({inventory,buildings,roads,zones,sampleRadius,samples},null,2));
