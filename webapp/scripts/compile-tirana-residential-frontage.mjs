// Offline only. The generators for gates and pedestrian rails run before this supplement.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compile} from './compile-tirana-mapped-boundaries.mjs';
import {pointInUrbanBounds} from '../src/games/tiranastreets/shared/urbanBounds.mjs';
import {bounds,inside,spatialIndex} from '../src/games/tirana-city-completion/placementCore.mjs';
import {wallSegmentDistance} from '../src/games/tirana-environment/perimeterWallCore.mjs';
import {CLIPPED_WALL_PANELS} from '../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS,RESIDENTIAL_FRONTAGE_SOURCE} from '../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../src/games/tirana-environment/residentialYardData.mjs';
import {PEDESTRIAN_RAILS} from '../src/games/tirana-environment/pedestrianRailData.mjs';
import {CITY_GROUND_RAILINGS} from '../src/games/tiranastreets/shared/landscape.mjs';
import {CATHEDRAL_RAIL_RUNS} from '../src/games/tirana-environment/cathedralRailingLayout.mjs';
import {CITY_SOURCE} from '../src/games/tirana-city-source/sourceData.mjs';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {STREET_LIFE} from '../src/games/tirana-street-life/streetLifeData.mjs';
import {paths} from '../src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {TRACKS,makeTrack} from '../src/games/kartroyale/simulation.mjs';
import {trackSurfaceTriangles} from '../src/games/kartroyale/tyreBarrierCore.mjs';

const established=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS];
const point=({x,z})=>[x,z];
const size=([x,z,u,v],pad)=>[x-pad,z-pad,u+pad,v+pad];

// The world masks alone can't see the procedural gates, kiosk cabinets and
// other artist-authored objects. Test the full beam, including the coping.
export function fixtureClearance(tracks){
  const blocks=[],surfaces=[];
  const keep=(a,b,pad)=>blocks.push({a,b,pad});
  for(const {a,b} of [...CITY_GROUND_RAILINGS,...CATHEDRAL_RAIL_RUNS])keep(a,b,1);
  for(const [,,x,z,u,v] of PEDESTRIAN_RAILS)keep([x,z],[u,v],1);
  for(const [x,z,u,v,,,gate,,dx,dz] of RESIDENTIAL_YARD_ROWS){
    keep([x,z],[u,v],.9);
    if(gate){
      const centre=[(x+u)/2,(z+v)/2];
      keep(centre,[centre[0]+dx,centre[1]+dz],gate/2+.35);
    }
  }
  for(const {point:p,tags:t} of NEIGHBOURHOOD.places)if(t.shop==='kiosk')keep(p,p,4.2);
  for(const {p} of CITY_SOURCE.entrances)keep(p,p,2.5);
  for(const p of STREET_LIFE.stops)keep(point(p),point(p),2.5);
  for(const {a,b,width} of paths)keep(point(a),point(b),width/2+.8);
  for(const track of tracks){
    for(const tri of trackSurfaceTriangles(track)){
      surfaces.push(tri);
      tri.forEach((a,i)=>keep(a,tri[(i+1)%3],.7));
    }
  }
  const edges=spatialIndex(blocks,({a,b,pad})=>size(bounds([a,b]),pad));
  const areas=spatialIndex(surfaces,bounds);
  return ({a,b,x,z,len,depth})=>{
    const half=(depth+.055)/2;
    if(!pointInUrbanBounds(a,half)||!pointInUrbanBounds(b,half))return false;
    if(edges(x,z,len/2+half).some(r=>wallSegmentDistance(a,b,r.a,r.b)<r.pad+half))return false;
    return !areas(x,z).some(p=>inside(x,z,p));
  };
}

export function compileFrontage(input){
  const {contexts}=input.provenance;
  const returns=contexts?.['residential street 24–55 m']>0;
  const allowed=returns?['residential street 24–55 m']:['residential polygon','residential street'];
  if(!contexts||!Object.keys(contexts).length||Object.keys(contexts).some(k=>!allowed.includes(k)))
    throw Error('Expected --residential-frontage or --residential-returns intermediate');
  const tracks=TRACKS.map(({id})=>makeTrack(id));
  const prior=returns?[...established,...RESIDENTIAL_FRONTAGE_PANELS]:established;
  const previous=new Set(prior.map(r=>r[0]));
  // Only inherit a visual estimate on the same otherwise untagged fence.
  // Never replace a surveyed height or a tagged material with a prior guess.
  const inherited=new Set(returns ? RESIDENTIAL_FRONTAGE_SOURCE.estimatedPickets.ways : []);
  const candidates=new Set(input.plainFences.filter(id=>!previous.has(id)||inherited.has(id)));
  // Unspecified, previously unseen fence ways can use the existing ironwork
  // instead of wire. This choice is visual and is reported in the provenance.
  const modeled=input.rows.map(r=>candidates.has(r[0])&&r[8]==='wire-mesh'&&!r[9]
    ? [...r.slice(0,6),1.25,r[7],'metal-rail',false] : r);
  const result=compile({...input,rows:modeled},{tracks,established:prior,clearFixtures:fixtureClearance(tracks),reserveEstablished:returns});
  const pickets=result.rows.filter(r=>candidates.has(r[0])&&r[8]==='metal-rail');
  result.stats.estimatedPickets={ways:[...new Set(pickets.map(r=>r[0]))].sort((a,b)=>a-b),panels:pickets.length};
  result.stats.additionalWays=new Set(result.rows.filter(r=>!previous.has(r[0])).map(r=>r[0])).size;
  return result;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [, ,source,output]=process.argv;
  if(!source)throw Error('Usage: node webapp/scripts/compile-tirana-residential-frontage.mjs INTERMEDIATE.json [OUTPUT.mjs]');
  const {rows,stats}=compileFrontage(JSON.parse(readFileSync(source,'utf8')));
  const returns=stats.contexts['residential street 24–55 m']>0;
  const prefix=returns?'RESIDENTIAL_RETURN':'RESIDENTIAL_FRONTAGE';
  const file=returns?'mappedResidentialReturnData.mjs':'mappedResidentialFrontageData.mjs';
  const target=output||new URL('../src/games/tirana-environment/'+file,import.meta.url);
  writeFileSync(target,'// © OpenStreetMap contributors, ODbL 1.0. Generated by compile-tirana-residential-frontage.mjs.\n'+
    'export const '+prefix+'_SOURCE='+JSON.stringify(stats)+';\n'+
    'export const '+prefix+'_PANELS=[\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n];\n');
  console.log(JSON.stringify(stats));
}
