// Fit only the visual estimate, after lighting and street hardware have
// been resolved. The original inventory and OSM source points stay intact.
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {pavementHeight} from '../../src/games/tiranastreets/shared/streetLayout.mjs';
import {STREET_PROPS} from '../../src/games/tiranastreets/shared/streetDressing.mjs';
import {RAILINGS,RIVER_SEGMENTS} from '../../src/games/tiranastreets/shared/landscape.mjs';
import {BENCH_INPUT} from '../../src/games/tirana-neighbourhood/benchSites.mjs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {RINIA_SEATS} from '../../src/games/tirana-environment/riniaGardens.mjs';
import {mappedHedgeCells,mappedPerimeterCells} from '../../src/games/tirana-environment/mappedPerimeterPlan.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS} from '../../src/games/tirana-environment/yardInfillData.mjs';
import {rackIntersectsSegment,rackFootprint} from '../../src/games/tirana-environment/kavajaRacks.mjs';
import {publicRackRows} from '../../src/games/tirana-environment/streetFixtureExclusions.mjs';
import {LAMPS} from '../../src/games/tirana-environment/urbanLampRegistry.mjs';
import {STREET_DETAILS} from '../../src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {BUS_STOPS} from '../../src/games/tirana-street-life/transitData.mjs';
import {TRANSIT_SITES} from '../../src/games/tirana-street-life/transitRows.mjs';
import {GARDENS,SQUARE_FLAGS,SQUARE_GARDEN_TREES} from '../../src/games/tirana-landmarks/squareGarden.mjs';
import {URBAN_SIGNAL_NODES} from '../../src/games/tirana-street-life/urbanStreetNodes.mjs';
import {YARD_OPENINGS} from '../../src/games/tirana-environment/mappedYardEnclosures.mjs';
import {CANOPY_TREES} from '../../src/games/tirana-street-life/canopyRegistry.mjs';
import {TAXI_RANKS} from '../../src/games/tirana-street-life/taxiRankData.mjs';
import {COURTYARD_ROWS,OUTDOOR_ROWS} from '../../src/games/tirana-street-life/outdoorRows.mjs';
import {bounds,distance,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {CITY_COMPLETION} from '../../src/games/tirana-city-completion/data.mjs';
import {streetFixtureClearance} from './streetFixtureClearance.mjs';
import {benchBody,benchCorridors,overlaps} from './benchWalkClearance.mjs';

function obstacles(seats){
  const {trees,fixtures,parking}=CITY_COMPLETION;
  const occupied=streetFixtureClearance([],STREET_DETAILS,fixtures,[...trees,...CANOPY_TREES],[
    ...GARDENS.flatMap(g=>g.seats.map(([,x,z])=>({x,z,r:1.36}))),
    ...SQUARE_FLAGS.map(({x,z})=>({x,z,r:1.36})),
    ...SQUARE_GARDEN_TREES.map(({x,z})=>({x,z,r:.55})),
    ...URBAN_SIGNAL_NODES.map(([,,x,z])=>({x,z,r:.23})),
    ...YARD_OPENINGS.map(([x,z,w])=>({x,z,r:w/2+.4})),
    ...CITY_COMPLETION.shrubs.map(({x,z})=>({x,z,r:.38})),
    ...BUS_STOPS,...TAXI_RANKS.map(({x,z})=>({x,z,r:.46})),
    ...TRANSIT_SITES.map(([,x,z])=>({x,z,r:2.2})),
    ...fixtures.filter(f=>f.kind==='street_lamp').map(({x,z})=>({x,z,r:.23})),
    ...LAMPS.map(({x,z})=>({x,z,r:.3})),
    ...[...STREET_PROPS,...publicRackRows.map(rackFootprint)].map(({x,z,radius})=>({x,z,r:radius})),
    ...parking.flatMap(p=>p.bays.map(q=>({x:q.x,z:q.z,r:Math.hypot(q.w,q.d)/2}))),
    ...COURTYARD_ROWS.map(([,,x,z])=>({x,z,r:1.2})),...OUTDOOR_ROWS.map(([,,,,x,z])=>({x,z,r:1.2}))
  ],[]);
  const buildings=spatialIndex(WORLD.buildings.filter(b=>!(b.minHeight>1.25)),b=>bounds(b.p),32);
  const walls=spatialIndex([...mappedPerimeterCells(WORLD).values(),...mappedHedgeCells(WORLD).values()].flat()
    .concat([...YARD_INFILL_ROWS,...RESIDENTIAL_YARD_ROWS].map(([x,z,u,v])=>({a:[x,z],b:[u,v],depth:.27})),RAILINGS),
    p=>bounds([p.a,p.b]),32);
  const water=spatialIndex([...WORLD.water.filter(Array.isArray),...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))],bounds);
  const streams=spatialIndex(RIVER_SEGMENTS,r=>bounds([r.a,r.b]));
  const benches=spatialIndex(seats,p=>[p.x,p.z,p.x,p.z],32);
  return (p,old)=>{
    const {x,z,radius:r}=p;
    const track={x:(old.x+x)/2,z:(old.z+z)/2,yaw:Math.atan2(old.z-z,x-old.x),
      halfWidth:Math.hypot(old.x-x,old.z-z)/2,halfDepth:.02};
    if(occupied(p,r))return true;
    if(buildings(x,z,r+.2).some(b=>overlaps(p,b.p,.15)||overlaps(track,b.p)))return true;
    if(walls(x,z,r+1).some(w=>rackIntersectsSegment(p,w.a,w.b,(w.depth??.2)*.5+.05)||
      rackIntersectsSegment(track,w.a,w.b,(w.depth??.2)*.5)))return true;
    if(water(x,z,r+.3).some(ring=>overlaps(p,ring,.25))||
       streams(x,z,30).some(s=>distance([x,z],s.a,s.b)<r+s.width/2+.25))return true;
    // Index keys predate any shift of up to 1.25 m. Check the current
    // coordinates of each neighbour in a suitably padded window.
    return benches(x,z,4).some(q=>p.id!==q.id&&Math.hypot(x-q.x,z-q.z)<r+q.radius+.05);
  };
}

export function compile(){
  const source=new Map(NEIGHBOURHOOD.places.filter(p=>p.point&&p.tags.amenity==='bench')
    .map(p=>[Number(p.id.split('/')[1]),p.point]));
  const reserved=new Set(RINIA_SEATS.map(([id])=>id));
  const seats=BENCH_INPUT.map(benchBody),obstacle=obstacles(seats);
  const {conflicts,move}=benchCorridors(WORLD.roads);
  const rows=[],before={path:0,sidewalk:0},cleared={path:0,sidewalk:0};
  for(const [index,seat] of seats.entries()){
    const zones=conflicts(seat);
    if(!zones.length)continue;
    const kind=zones.some(a=>a.foot)?'path':'sidewalk';
    before[kind]++;
    if(reserved.has(seat.id)||!source.has(seat.id))continue;
    const next=move(seat,source.get(seat.id),zones,obstacle);
    if(!next)continue;
    const {id,x,z}=next;
    rows.push([index,id,seat.x,seat.z,x,z,Math.round(pavementHeight(x,z)*100)]);
    Object.assign(seat,{x,z});
    cleared[kind]++;
  }
  return {rows,before,cleared};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {rows,before,cleared}=compile();
  const output=new URL('../../src/games/tirana-neighbourhood/benchWalkData.mjs',import.meta.url);
  const text='// Generated by compileBenchWalkFits.mjs. © OpenStreetMap contributors, ODbL 1.0.\n'+
    '// [slot, node, old x, old z, fitted x, fitted z, pavement cm]\nexport const BENCH_WALK_FITS = [\n'+
    rows.map(row=>JSON.stringify(row)).join(',\n')+'\n];\n';
  if(process.argv.includes('--check')){
    if(text!==readFileSync(output,'utf8'))throw Error('Stale walk clearance. Run compileBenchWalkFits.mjs');
  }else writeFileSync(output,text);
  console.log({seats:BENCH_INPUT.length,before,cleared,fits:rows.length});
}
