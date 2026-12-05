/** Read-only release preflight. Profiles the game's existing elevation source
 * against its current gameplay surface; never substitutes estimated grades for
 * road engineering data, or modifies the live map. */
import {pathToFileURL} from 'node:url';
import {WORLD as RACING} from '../src/games/tiranastreets/shared/world.mjs';
import {WORLD as STREETS} from '../src/games/tiranastreets-november/shared/world.mjs';
import {elevation,groundHeight,TRAVEL_BOUNDS,TERRAIN_ATTRIBUTION} from '../src/games/tirana-east/terrainCore.mjs';
import {urbanReliefHeight} from '../src/games/tirana-east/urbanReliefCandidate.mjs';
import {TERRAIN} from '../src/games/tirana-east/terrainData.mjs';
import {TRACKS,makeTrack} from '../src/games/kartroyale/simulation.mjs';
import {surfaceHeight} from '../src/games/kartroyale/racingSurface.mjs';

const metresPerLatitude = 111320;
const round = (n,d=2)=>Number(n.toFixed(d));
export function sampleGeo(x,z,origin=RACING.origin){
  if(![x,z,...origin].every(Number.isFinite))throw new TypeError('Non-finite map coordinate');
  return {lat:origin[0]-z/metresPerLatitude,lon:origin[1]+x/(metresPerLatitude*Math.cos(origin[0]*Math.PI/180))};
}
const inside=(x,z,[a,b,c,d])=>x>=a&&z>=b&&x<=c&&z<=d;
const covered=(x,z)=>TERRAIN.grids.some(g=>inside(x,z,[g.x,g.z,g.x+(g.nx-1)*g.step,g.z+(g.nz-1)*g.step]));
const span=(v)=>[round(Math.min(...v)),round(Math.max(...v))];

export function reliefProfile(points,runtime,terrain=elevation,interval=100){
  if(!Number.isFinite(interval)||interval<100)throw new RangeError('Use a sampling interval of at least 100 m');
  if(!points.length||points.some(p=>![p.x,p.z].every(Number.isFinite)))throw new TypeError('Invalid path');
  const output=[];let total=0,next=interval,previous=points[0];
  function push(x,z,d){
    if(!covered(x,z))throw new RangeError('Outside existing terrain coverage');
    const y=terrain(x,z),current=runtime(x,z);
    if(!Number.isFinite(y)||!Number.isFinite(current))throw new TypeError('Invalid elevation');
    output.push({...sampleGeo(x,z),distance:d,y,current});
  }
  push(previous.x,previous.z,0);
  for(const point of points.slice(1)){
    const dx=point.x-previous.x,dz=point.z-previous.z,len=Math.hypot(dx,dz);
    while(len>0&&next<=total+len){const t=(next-total)/len;push(previous.x+dx*t,previous.z+dz*t,next);next+=interval;}
    total+=len;previous=point;
  }
  if(total-output.at(-1).distance>1e-6)push(previous.x,previous.z,total);
  return output;
}

export function auditRoads(world){
  let flatRuntime=0,roads=0,placeholderCount=0,long=0,longGrade5=0,flatWithRelief=0;
  const heights=[];
  for(const r of world.roads){
    if(r.bridge||r.walk||r.cycle||Number(r.layer)||r.tunnel||["private","no"].includes(r.access)||["private","no"].includes(r.motorVehicle))continue;
    if(!r.a||!r.b||![...r.a,...r.b].every(Number.isFinite))continue;
    const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
    if(!inside(x,z,TRAVEL_BOUNDS)||![r.a,r.b].every(([u,v])=>covered(u,v)))continue;
    roads++;
    const y=elevation(x,z);heights.push(y);
    if(Math.abs(groundHeight(x,z))<.001)flatRuntime++;
    const d=Math.hypot(r.a[0]-r.b[0],r.a[1]-r.b[1]);
    if(d<100)continue;
    long++;
    const realDiff=elevation(...r.b)-elevation(...r.a);
    const runtimeDiff=groundHeight(...r.b)-groundHeight(...r.a);
    if(Math.abs(realDiff)/d>=.05){longGrade5++;if(Math.abs(runtimeDiff)<.001)flatWithRelief++;}
  }
  for(const b of world.buildings)if(b.h===3.2)placeholderCount++;
  return {rawRoadRecords:world.roads.length,eligibleRoadSegmentRecords:roads,flatRuntimeMidpoints:flatRuntime,terrainMidpointRangeM:span(heights),
    storedBuildings:world.buildings.length,buildingHeight3_2m:placeholderCount,longRoadSegments100m:long,terrainEstimatedGradeAtLeast5Percent:longGrade5,ofThoseRuntimeGradeZero:flatWithRelief};
}

export function report(){
 return {terrainSource:TERRAIN.source,attribution:TERRAIN_ATTRIBUTION,projection:{origin:RACING.origin,axis:'x east, z south',elevationUnits:'m above sea level estimated from terrain source'},
  street:auditRoads(STREETS),racing:auditRoads(RACING),
  tracks:TRACKS.map(({id})=>{
    const t=makeTrack(id),p=reliefProfile(t.points,(x,z)=>surfaceHeight(t,x,z));
    const candidate=reliefProfile(t.points,urbanReliefHeight);
    return {id,terrainMode:t.terrainMode??'flat',samples:p.length,terrainRangeM:span(p.map(s=>s.y)),runtimeRangeM:span(p.map(s=>s.current)),candidateLocalRangeM:span(candidate.map(s=>s.current))};
  })};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(report(),null,2));
