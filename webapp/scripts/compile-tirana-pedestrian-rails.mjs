// Regenerate from the same pinned OSM archive as the perimeter wall importer.
// No rail is generated from the width, class or assumed location of a street.
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {WORLD as streets} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../src/games/kartroyale/racingWorld.mjs';
import {bounds,inside,spatialIndex,distance} from '../src/games/tirana-city-completion/placementCore.mjs';
import {CITY_GROUND_RAILINGS} from '../src/games/tiranastreets/shared/landscape.mjs';
import {STREET_DETAILS} from '../src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {CITY_SOURCE} from '../src/games/tirana-city-source/sourceData.mjs';
import {STREET_LIFE} from '../src/games/tirana-street-life/streetLifeData.mjs';
import {CATHEDRAL_RAIL_RUNS} from '../src/games/tirana-environment/cathedralRailingLayout.mjs';
import {CLIPPED_WALL_PANELS} from '../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../src/games/tirana-environment/residentialYardData.mjs';
import {wallSegmentDistance} from '../src/games/tirana-environment/perimeterWallCore.mjs';

const source=new URL('../../assets-source/tirana-urban/',import.meta.url);
const target=new URL('../src/games/tirana-environment/pedestrianRailData.mjs',import.meta.url);
const pin='dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602';
const cm=n=>Math.round(n*100)/100;
const point=({lon,lat})=>[cm((lon-19.8188)*111320*Math.cos(41.3275*Math.PI/180)),cm((41.3275-lat)*111320)];

function worldCheck(world) {
  const roads=spatialIndex(world.roads.filter(r=>!r.tunnel&&r.w>0),r=>bounds([r.a,r.b]));
  const houses=spatialIndex(world.buildings.filter(h=>h.p?.length),h=>bounds(h.p));
  return (a,b,x,z)=>{
    let roadside=false;
    for(const r of roads(x,z,32)) {
      const gap=wallSegmentDistance(a,b,r.a,r.b)-r.w/2;
      if(gap<(r.bridge?3.2:.45))return false;
      if(!r.walk&&!r.cycle&&gap<6)roadside=true;
    }
    return roadside&&!houses(x,z,3).some(({p})=>inside(x,z,p)||p.some((q,i)=>wallSegmentDistance(a,b,q,p[(i+1)%p.length])<.55));
  };
}

export function compilePedestrianRails() {
  const {parts}=JSON.parse(readFileSync(new URL('source.osm.json.gz.parts.json',source)));
  const archive=Buffer.concat(parts.map(({file})=>readFileSync(new URL(file,source))));
  if(createHash('sha256').update(archive).digest('hex')!==pin)throw Error('Unexpected Tirana map archive');
  const {elements}=JSON.parse(gunzipSync(archive));
  const nodes=new Map(), openings=[];
  for(const n of elements)if(n.type==='node'){
    nodes.set(n.id,n);
    const t=n.tags;
    if(t.entrance||t.highway==='crossing'||t.barrier?.includes('gate')||t.barrier==='entrance')openings.push(point(n));
  }
  for(const e of CITY_SOURCE.entrances)openings.push(e.p);
  for(const {x,z} of [...STREET_LIFE.stops,...STREET_DETAILS.decals.filter(d=>d.kind.includes('zebra'))])openings.push([x,z]);
  const entrances=spatialIndex(openings,([x,z])=>[x,z,x,z]);
  const boundaries=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS];
  const occupied=spatialIndex([...CITY_GROUND_RAILINGS,...CATHEDRAL_RAIL_RUNS,
    ...boundaries.map(r=>({a:r.slice(2,4),b:r.slice(4,6)})),
    ...RESIDENTIAL_YARD_ROWS.map(r=>({a:r.slice(0,2),b:r.slice(2,4)}))],r=>bounds([r.a,r.b]));
  const checks=[worldCheck(streets),worldCheck(racing)];
  const rows=[];
  for(const {type,tags:t,nodes:ids,id} of elements){
    if(type!=='way'||t.barrier!=='fence'||t.fence_type!=='railing'||t.access||t.bridge||t.tunnel||
      t.layer||t.level||t.indoor||t.disused||t.abandoned||t.security||t.electric||
      (t.material&&t.material!=='metal')||ids.some(n=>!nodes.has(n)))continue;
    const height=Number(t.height??1.04);
    if(!(height>=.45&&height<=1.4))continue;
    for(let edge=0;edge<ids.length-1;edge++){
      const p=point(nodes.get(ids[edge])),q=point(nodes.get(ids[edge+1]));
      const count=Math.ceil(Math.hypot(p[0]-q[0],p[1]-q[1])/2.1);
      const at=i=>p.map((v,k)=>cm(v+(q[k]-v)*i/count));
      for(let i=0;i<count;i++){
        const a=at(i),b=at(i+1),x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
        if(Math.hypot(a[0]-b[0],a[1]-b[1])<.65||
          entrances(x,z,4).some(p=>distance(p,a,b)<2.6)||
          occupied(x,z,3).some(r=>wallSegmentDistance(a,b,r.a,r.b)<.92)||
          !checks.every(check=>check(a,b,x,z)))continue;
        rows.push([id,edge,...a,...b,height]);
      }
    }
  }
  return rows;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const rows=compilePedestrianRails();
  const length=rows.reduce((s,[,,ax,az,bx,bz])=>s+Math.hypot(bx-ax,bz-az),0);
  console.log({ways:new Set(rows.map(r=>r[0])).size,bays:rows.length,metres:cm(length)});
  writeFileSync(target,'// © OpenStreetMap contributors, ODbL 1.0. Generated by compile-tirana-pedestrian-rails.mjs.\n'+
    '// OSM way, edge index, start x/z, end x/z, height in metres.\nexport const PEDESTRIAN_RAILS=[\n'+
    rows.map(r=>JSON.stringify(r)).join(',\n')+'\n];\n');
}
