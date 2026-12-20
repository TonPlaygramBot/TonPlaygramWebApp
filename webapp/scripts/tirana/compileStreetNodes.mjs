// Source filtering and full path/fixture checks run once outside the game.
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {bounds,inside,distance,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {CITY_COMPLETION as city} from '../../src/games/tirana-city-completion/data.mjs';
import {STREET_DETAILS} from '../../src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {CANOPY_CANDIDATES,CANOPY_SOURCE_TREES} from '../../src/games/tirana-street-life/canopyRegistry.mjs';
import {mappedTrunk} from '../../src/games/tirana-street-life/mappedTrunk.mjs';
import {treeOccupancy} from '../../src/games/tirana-street-life/canopyCore.mjs';
import {BUS_STOPS} from '../../src/games/tirana-street-life/transitData.mjs';
import {TRANSIT_SITES} from '../../src/games/tirana-street-life/transitSites.ts';
import {TAXI_RANKS} from '../../src/games/tirana-street-life/taxiRankData.mjs';
import {BENCHES} from '../../src/games/tirana-neighbourhood/benchSites.mjs';
import {SQUARE_GARDEN_TREES,GARDENS,SQUARE_FLAGS} from '../../src/games/tirana-landmarks/squareGarden.mjs';
import {publicRackRows} from '../../src/games/tirana-environment/streetFixtureExclusions.mjs';
import {mappedPerimeterCells,mappedHedgeCells} from '../../src/games/tirana-environment/mappedPerimeterPlan.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';
import {YARD_OPENINGS} from '../../src/games/tirana-environment/mappedYardEnclosures.mjs';
import {LAMPS} from '../../src/games/tirana-environment/urbanLampRegistry.mjs';
import {keepRiniaTree} from '../../src/games/tirana-environment/riniaGardens.mjs';
import {keepSquareTree} from '../../src/games/tirana-environment/publicRealmCore.mjs';
import {LANA_VERGE} from '../../src/games/tirana-environment/lanaBankData.mjs';
import {RAILINGS,RIVER_SEGMENTS} from '../../src/games/tiranastreets/shared/landscape.mjs';
import {pointInUrbanBounds} from '../../src/games/tiranastreets/shared/urbanBounds.mjs';
import {STREET_PROPS} from '../../src/games/tiranastreets/shared/streetDressing.mjs';
import {clearStreetPoint as sharedClear} from '../../src/games/tiranastreets/shared/streetSafety.mjs';
import {WORLD} from '../../src/games/tiranastreets-november/shared/world.mjs';
import {clearStreetPoint} from '../../src/games/tiranastreets-november/shared/streetSafety.mjs';
import {OSM_SIGNAL_NODES} from '../../src/games/tiranastreets-november/shared/verifiedStreetFixtureData.mjs';
import {resolveVerifiedSignals} from '../../src/games/tiranastreets-november/shared/verifiedSignalCore.mjs';
import {poleClear,roadsNear,SIGNALS,SOLO_SIGNAL_FIXTURES} from '../../src/games/tiranastreets-november/shared/streetLayout.mjs';
import {streetFixtureClearance} from './streetFixtureClearance.mjs';

const source={file:'albania-261212.osm.pbf',sha256:'93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf'};
const output=new URL('../../src/games/tirana-street-life/urbanStreetNodes.mjs',import.meta.url);

export function streetConflict(){
 const mounts=city.fixtures.filter(p=>p.kind!=='traffic_signals');
 const reserve=[
  ...BUS_STOPS,
  ...GARDENS.flatMap(g=>g.seats.map(([,x,z])=>({x,z,r:1.36}))),
  ...SQUARE_FLAGS.map(({x,z})=>({x,z,r:1.36})),
  ...TRANSIT_SITES.map(([,x,z,,kind])=>({x,z,r:kind==='shelter'?1.96:kind==='rack'?1.34:.67})),
  ...TAXI_RANKS.map(({x,z})=>({x,z,r:.46})),
  ...LAMPS.map(p=>({x:p.x,z:p.z,r:.3})),
  ...city.fixtures.filter(p=>p.kind==='street_lamp').map(p=>({x:p.x,z:p.z,r:.25})),
  ...STREET_PROPS.map(p=>({x:p.x,z:p.z,r:p.radius})),
  ...publicRackRows.map(([,x,z])=>({x,z,r:2})),
  ...YARD_OPENINGS.map(([x,z,w])=>({x,z,r:w/2+.4})),
  ...city.parking.flatMap(p=>p.bays.map(q=>({x:q.x,z:q.z,r:Math.hypot(q.w,q.d)/2})))
 ];
 const conflict=streetFixtureClearance(WORLD.roads,STREET_DETAILS,mounts,[],reserve,BENCHES);
 const segment=({a,b})=>bounds([a,b]);
 const walls=spatialIndex([
  ...[...mappedPerimeterCells(WORLD).values(),...mappedHedgeCells(WORLD).values()].flat(),
  ...RESIDENTIAL_YARD_ROWS.map(([x,z,u,v])=>({a:[x,z],b:[u,v]})),...RAILINGS
 ],segment);
 const river=spatialIndex(RIVER_SEGMENTS,segment);
 const water=spatialIndex([...WORLD.water.filter(Array.isArray),...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))],bounds);
 return (t,r)=>{
  const {x,z}=t, point=[x,z];
  if(!pointInUrbanBounds(t,r)||!clearStreetPoint(t,r)||!sharedClear(t,r))return 'road or building';
  if(walls(x,z,r+1).some(p=>distance(point,p.a,p.b)<r+(p.depth??.25)/2+.12))return 'perimeter';
  if(water(x,z,r+1).some(p=>inside(x,z,p)))return 'water';
  if(river(x,z,10).some(p=>distance(point,p.a,p.b)<r+7))return 'river';
  return conflict(t,r);
 };
}

export function compileNodes(input){
 if(input.sha256!==source.sha256)throw Error('Unreviewed Albania extract');
 const conflict=streetConflict();
 const oldTrees=[...CANOPY_CANDIDATES,...CANOPY_SOURCE_TREES,...city.trees].filter(t=>t.zone!=='geofabrik-point');
 const owned=new Set(oldTrees.map(t=>t.id));
 const nearby=treeOccupancy([...oldTrees,...SQUARE_GARDEN_TREES,...LANA_VERGE.map(([,x,z])=>({x,z}))],2.2);
 const treeNodes=[],trunkFixes=[];
 const original=new Map(CANOPY_CANDIDATES.filter(t=>t.zone!=='geofabrik-point').map(t=>[t.id,t]));
 const ground=spatialIndex([...oldTrees,...LANA_VERGE.map(([,x,z])=>({x,z}))],t=>[t.x,t.z,t.x,t.z]);
 const updated=treeOccupancy([],1.6);
 for(const row of input.trees){
  const t=mappedTrunk(row);
  const old=original.get(t.id);
  if(owned.has(t.id)){
   if(!old||!['square-gardens','mapped-trunk'].includes(old.zone))continue;
   const delta=Math.hypot(t.x-old.x,t.z-old.z);
   if(delta<.1||delta>24)continue;
   if(ground(t.x,t.z,1.6).some(q=>q.id!==t.id&&Math.hypot(t.x-q.x,t.z-q.z)<1.6))continue;
  }else if(nearby.has(t.x,t.z))continue;
  if(updated.has(t.x,t.z)||!keepSquareTree(t)||!keepRiniaTree(t))continue;
  if(SQUARE_GARDEN_TREES.some(q=>Math.hypot(t.x-q.x,t.z-q.z)<4.3))continue;
  if(!pointInUrbanBounds(t,Math.max(1,t.crown/2))||conflict(t,.85))continue;
  if(city.fixtures.some(p=>p.kind==='traffic_signals'&&Math.hypot(p.x-t.x,p.z-t.z)<2))continue;
  if(SOLO_SIGNAL_FIXTURES.some(p=>p.id.startsWith('signal-')&&Math.hypot(p.x-t.x,p.z-t.z)<2))continue;
  nearby.add(t);updated.add(t);owned.add(t.id);
  if(old)trunkFixes.push(row);
  else treeNodes.push(row);
 }
 const prior=new Set(OSM_SIGNAL_NODES.filter(p=>p[5]!==source.file).map(p=>p[0]));
 const controls=input.signals.filter(t=>!prior.has(t[0])).map(t=>[...t,source.file]);
 const active=resolveVerifiedSignals(controls,city.fixtures,roadsNear,poleClear);
 const signalNodes=[],legacy=SIGNALS.filter(p=>!p.source);
 const previous=SOLO_SIGNAL_FIXTURES.filter(p=>p.id.startsWith('signal-')||prior.has(+p.id.slice(5)));
 for(const s of active){
  const {x,z}=s;
  // The source may be newer than a road edge. Never pull an old control
  // onto a new alignment or rephase an existing simulated crossroads.
  if(legacy.some(p=>Math.hypot(p.x-x,p.z-z)<46))continue;
  const direction=s.tags['traffic_signals:direction'];
  if(!roadsNear(x,z).some(r=>{
   const forward=direction==='forward',end=forward?r.b:r.a;
   return 'node/'+(forward?r.nodeB:r.nodeA)===s.id&&Math.hypot(x-end[0],z-end[1])<=.6;
  }))continue;
  const p={x:s.poleX,z:s.poleZ};
  if(nearby.has(p.x,p.z)||conflict(p,.23)||previous.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<1.2))continue;
  previous.push(p);
  signalNodes.push(controls.find(row=>'node/'+row[0]===s.id));
 }
 const array=rows=>'[\n'+rows.map(p=>' '+JSON.stringify(p)).join(',\n')+'\n]';
 return '// © OpenStreetMap contributors, ODbL 1.0. Geofabrik Albania 2026-12-12.\n'+
  '// Generated by extract-tirana-trunks-and-signals.py and tirana/compileStreetNodes.mjs.\n'+
  'export const URBAN_SOURCE='+JSON.stringify(source)+';\n'+
  'export const URBAN_TREE_NODES='+array(treeNodes)+';\n'+
  'export const URBAN_TRUNK_FIXES='+array(trunkFixes)+';\n'+
  'export const URBAN_SIGNAL_NODES='+array(signalNodes)+';\n';
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const data=JSON.parse(readFileSync(process.argv[2],'utf8'));
 const result=compileNodes(data);
 if(process.argv.includes('--check')){
  if(readFileSync(output,'utf8')!==result)throw Error('Stale urban street nodes');
 }else writeFileSync(output,result);
}
