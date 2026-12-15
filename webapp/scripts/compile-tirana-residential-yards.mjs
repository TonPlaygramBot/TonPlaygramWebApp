// Run from the repository root: node webapp/scripts/compile-tirana-residential-yards.mjs
import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {WORLD as streets} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../src/games/kartroyale/racingWorld.mjs';
import {pointInUrbanBounds} from '../src/games/tiranastreets/shared/urbanBounds.mjs';
import {CITY_GROUND_RAILINGS,RIVER_PATHS} from '../src/games/tiranastreets/shared/landscape.mjs';
import {paths} from '../src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {TRACKS,makeTrack} from '../src/games/kartroyale/simulation.mjs';
import {trackSurfaceTriangles} from '../src/games/kartroyale/tyreBarrierCore.mjs';
import {REVIEWED_ROOF_SITES} from '../src/games/tirana-city-source/reviewedRoofSites.mjs';
import {INSTITUTION_BUILDING_IDS} from '../src/games/tirana-city-source/registry.mjs';
import {HERO_IDS} from '../src/games/tirana-neighbourhood/assets.mjs';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {PLAYABLE_FOYERS} from '../src/games/tirana-neighbourhood/playableFoyers.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {AGED_HOUSING_IDS} from '../src/games/tirana-city-source/housingRegistry.mjs';
import {COMPLETED_BUILDING_IDS} from '../src/games/tirana-city-completion/buildingRegistry.mjs';
import {CITY_COMPLETION} from '../src/games/tirana-city-completion/data.mjs';
import {CITY_SOURCE} from '../src/games/tirana-city-source/sourceData.mjs';
import {BUSINESS_SIGN_BUILDING_IDS} from '../src/games/tirana-city-source/businessSignRegistry.mjs';
import {LANDMARK_DATA} from '../src/games/tirana-city-source/allLandmarks.mjs';
import {STREET_LIFE} from '../src/games/tirana-street-life/streetLifeData.mjs';
import {ARTERIAL_FRONTAGE_HOSTS} from '../src/games/tirana-street-life/arterialFrontageData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {HYDROGRAPHY} from '../src/games/tirana-environment/hydrography.mjs';
import {CATHEDRAL_RAIL_RUNS} from '../src/games/tirana-environment/cathedralRailingLayout.mjs';
import {CLIPPED_WALL_PANELS} from '../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {WALL_PANELS} from '../src/games/tirana-environment/mappedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {wallWorldMask,WALL_CELL} from '../src/games/tirana-environment/perimeterWallCore.mjs';
import {planResidentialYards} from '../src/games/tirana-environment/yardPlan.mjs';
import {groundHeight} from '../src/games/tirana-east/terrainCore.mjs';

const target = fileURLToPath(new URL('../src/games/tirana-environment/residentialYardData.mjs',import.meta.url));
const point = ({x,z})=>[x,z];
const cm = v=>Math.round(v*100);

export function yardConstraints() {
  const mapped = [...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS];
  const segments = [...mapped,...WALL_PANELS].map(r=>({a:r.slice(2,4),b:r.slice(4,6),pad:r[7]/2+.75}));
  for (const {a,b} of [...CITY_GROUND_RAILINGS,...CATHEDRAL_RAIL_RUNS]) segments.push({a,b,pad:1});
  for (const {a,b,width} of paths) segments.push({a:point(a),b:point(b),pad:width/2+.8});
  for (const {line,width} of [...RIVER_PATHS,...HYDROGRAPHY.paths]) {
    for (let i=1;i<line.length;i++) segments.push({a:line[i-1],b:line[i],pad:(width||4)/2+6.8});
  }
  const areas = [...streets.areas,...streets.parks,...streets.water.filter(Array.isArray),
    ...streets.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer)),
    ...LANDMARK_DATA.buildings.map(b=>b.p),...CITY_COMPLETION.parking.map(p=>p.p),
    ...NEIGHBOURHOOD.polygonFeatures.map(f=>f.p)];
  const storefronts = [...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...NEIGHBOURHOOD.storefronts];
  const ids = [...INSTITUTION_BUILDING_IDS,...BUSINESS_SIGN_BUILDING_IDS,...ARTERIAL_FRONTAGE_HOSTS,
    ...HERO_IDS,...AGED_HOUSING_IDS,...COMPLETED_BUILDING_IDS,...Object.keys(NEIGHBOURHOOD_REFERENCE_PROFILES),
    // The reviewed roofs have no confirmed use. building=yes is
    // for the default window renderer. Keep each outline in the world mask.
    ...REVIEWED_ROOF_SITES.map(b=>b.id),
    ...PLAYABLE_FOYERS.keys(),...NEIGHBOURHOOD.places.map(p=>p.buildingId),
    ...storefronts.map(s=>s.buildingId)];
  for (const {point:p,tags:t} of NEIGHBOURHOOD.places) {
    if (t.shop || t.amenity || t.office || t.tourism || t.historic) segments.push({a:p,b:p,pad:2.5});
  }
  for (const {p} of CITY_SOURCE.entrances) segments.push({a:p,b:p,pad:2.5});
  for (const prop of [...CITY_COMPLETION.trees,...CITY_COMPLETION.fixtures,...STREET_LIFE.stops]) {
    segments.push({a:point(prop),b:point(prop),pad:1.25});
  }
  for (const site of [...streets.landmarks,...STREET_LIFE.fuel,...storefronts]) {
    segments.push({a:point(site),b:point(site),pad:site.buildingId?4:12});
  }
  // Test the complete closed strip, including the final segment and
  // protruding corners of the actual triangles drawn at racing bends.
  for (const {id} of TRACKS) {
    const track=makeTrack(id), points=track.points;
    for (const [i,a] of points.entries()) {
      const b=points[(i+1)%points.length];
      segments.push({a:point(a),b:point(b),pad:Math.max(a.width||track.width,b.width||track.width)/2+2});
    }
    for (const tri of trackSurfaceTriangles(track)) {
      areas.push(tri);
      tri.forEach((a,i)=>segments.push({a,b:tri[(i+1)%3],pad:2}));
    }
  }
  const checks = [wallWorldMask(streets),wallWorldMask(racing)];
  const clear = p => {
    const heights = p.map(q=>groundHeight(...q));
    return p.every(q=>pointInUrbanBounds(q,.18)) && Math.max(...heights)-Math.min(...heights)<=.22 &&
      p.every((a,i)=>checks.every(check=>check(a,p[(i+1)%4],.36)));
  };
  return {segments,areas,clear,excludedIds:new Set(ids.map(String)),mappedCount:mapped.length};
}

export function compileYards(constraints=yardConstraints()) {
  const {plots,candidates,frontages} = planResidentialYards(streets,constraints);
  const cells=new Set(),km=new Set();
  let metres=0;
  for (const {p,gateWidth,partial} of plots) {
    const x=(p[0][0]+p[1][0])/2, z=(p[0][1]+p[1][1])/2;
    cells.add(Math.floor(x/WALL_CELL)+':'+Math.floor(z/WALL_CELL));
    km.add(Math.floor(x/1000)+':'+Math.floor(z/1000));
    metres-=gateWidth;
    for (let i=0;i<(partial?1:4);i++) metres+=Math.hypot(p[(i+1)%4][0]-p[i][0],p[(i+1)%4][1]-p[i][1]);
  }
  const fullYards=plots.filter(p=>!p.partial).length,frontOnly=plots.length-fullYards;
  const streetNames=new Set(plots.map(p=>p.street?.trim()).filter(Boolean)).size;
  const stats={candidates,frontages,yards:plots.length,residentialTags:plots.filter(p=>!p.generic).length,
    genericShells:plots.filter(p=>p.generic).length,rows:fullYards*4+frontOnly,metres:Math.round(metres),
    fullYards,frontOnly,streetNames,approaches:plots.filter(({path})=>path.some(Boolean)).length,
    gateCells:cells.size,kmCells:km.size,routes:TRACKS.length,mappedPanels:constraints.mappedCount};
  return {plots,stats};
}

export function encodeYards({plots,stats}) {
  // A single centimetre tuple per yard avoids a giant AST and keeps
  // identical corner coordinates at the meeting point of every pair.
  const tuples=plots.map(({p,height,style,gateWidth,seed,partial,path})=>
    [...p.slice(0,partial?2:4).flat().map(cm),cm(height),style,cm(gateWidth),seed,...path.map(cm)]);
  const encoded=gzipSync(JSON.stringify(tuples),{level:9}).toString('base64').match(/.{1,4096}/g)||[];
  return `// Generated by webapp/scripts/compile-tirana-residential-yards.mjs.
// Procedural game scenery. Geometry is approximate and does not represent surveyed parcels.
// Map data © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
import {decodeSource} from '../tirana-neighbourhood/decodeSource.mjs';
export const RESIDENTIAL_YARD_STATS=${JSON.stringify(stats)};
export const RESIDENTIAL_YARD_ROWS=decodeSource([
${encoded.map(s=>JSON.stringify(s)).join(',\n')}
]).flatMap(t=>t.length===10 ? [[t[0]/100,t[1]/100,t[2]/100,t[3]/100,t[4]/100,t[5],t[6]/100,t[7],t[8]/100,t[9]/100]]
  : [0,2,4,6].map(i=>[t[i]/100,t[i+1]/100,t[(i+2)%8]/100,t[(i+3)%8]/100,
    t[8]/100,t[9],i===0?t[10]/100:0,t[11],i===0?t[12]/100:0,i===0?t[13]/100:0]));
`;
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const result=compileYards();
  if (!result.plots.length) throw new Error('No clear yards found');
  const source=encodeYards(result);
  writeFileSync(process.argv[2]||target,source);
  console.log(JSON.stringify({...result.stats,bytes:Buffer.byteLength(source)}));
}
