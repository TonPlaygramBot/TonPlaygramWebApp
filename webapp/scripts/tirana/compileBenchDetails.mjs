// Existing curated point inventory plus checked public bench nodes. No network.
import {readFileSync,writeFileSync} from 'node:fs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {rackIntersectsSegment} from '../../src/games/tirana-environment/kavajaRacks.mjs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {RIVER_PATHS,RIVER_SEGMENTS} from '../../src/games/tiranastreets/shared/landscape.mjs';
import {pavementHeight} from '../../src/games/tiranastreets/shared/streetLayout.mjs';
import {curateMappedBenches,publicRealmSeatingZone} from '../../src/games/tirana-environment/publicRealmCore.mjs';
import {SQUARE_GARDEN_BENCH_IDS} from '../../src/games/tirana-landmarks/squareGarden.mjs';
import {CANOPY_TREES} from '../../src/games/tirana-street-life/canopyRegistry.mjs';
import {TRANSIT_SITES} from '../../src/games/tirana-street-life/transitSites.ts';
import {LAMPS} from '../../src/games/tirana-environment/urbanLampRegistry.mjs';
import {bounds,inside,spatialIndex,distance,nearestPoint} from '../../src/games/tirana-city-completion/placementCore.mjs';

const {sha256,tags}=JSON.parse(readFileSync(process.argv[2],'utf8'));
if(sha256!=='93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf'||Object.keys(tags).length<3000)
 throw Error('Verify the Geofabrik extract before rebuilding the seating inventory.');
const line=RIVER_PATHS[0]?.line??[];
const existing=NEIGHBOURHOOD.places.filter(p=>p.point&&p.tags.amenity==='bench')
 .map(p=>({id:p.id,x:p.point[0],z:p.point[1],tags:p.tags}));
const previous=new Set(existing.map(p=>p.id));
const seats=curateMappedBenches(existing,line).filter(p=>!SQUARE_GARDEN_BENCH_IDS.has(p.id));
const baseline=seats.length;
const [x0,z0,x1,z1]=WORLD.bounds;
const roads=spatialIndex(WORLD.roads.filter(r=>!r.layer&&!r.bridge&&!r.tunnel),r=>bounds([r.a,r.b]),32);
const buildings=spatialIndex(WORLD.buildings.filter(b=>!b.minHeight),b=>bounds(b.p),32);
const props=spatialIndex([...CANOPY_TREES,...LAMPS,...TRANSIT_SITES.map(([,x,z])=>({x,z,pad:2.2}))],p=>[p.x,p.z,p.x,p.z],32);
for(const [key,t] of Object.entries(tags)){
 const {x,z}=t,id='node/'+key;
 if(previous.has(id)||SQUARE_GARDEN_BENCH_IDS.has(id)||publicRealmSeatingZone(x,z,line))continue;
 if(x<x0||x>x1||z<z0||z>z1||seats.some(s=>Math.hypot(s.x-x,s.z-z)<2.5))continue;
 if(buildings(x,z,3).some(b=>inside(x,z,b.p)||b.p.some((a,i,p)=>distance([x,z],a,p[(i+1)%p.length])<1.17)))continue;
 if(props(x,z,5).some(p=>Math.hypot(x-p.x,z-p.z)<(p.pad??1.31)))continue;
 if(RIVER_SEGMENTS.some(r=>distance([x,z],r.a,r.b)<r.width/2+1.4))continue;
 const local=roads(x,z,16);
 if(local.some(r=>distance([x,z],r.a,r.b)<r.w/2+1.15))continue;
 if(!local.some(r=>r.walk&&distance([x,z],r.a,r.b)<12))continue;
 seats.push({id,x,z,tags:t});
}
const all=spatialIndex(seats,p=>[p.x,p.z,p.x,p.z],16);
const round=(v,n=2)=>Number(v.toFixed(n));
const records=[];
const stats={baseline,added:seats.length-baseline,path:0,row:0,direction:0,other:0,shortened:0,moved:0,omitted:0};
const styles=['timber','timber-flat','stone','stone-flat','metal','metal-flat'];
// The game's roads are sometimes wider than the surveyed verge. Check the
// entire rotated footprint and prefer a small local adjustment. Never draw a
// bench in moving traffic, even if there is no clear nearby alternative.
const water=spatialIndex([...WORLD.water.filter(Array.isArray),...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))],bounds);
const rivers=spatialIndex(RIVER_SEGMENTS,r=>bounds([r.a,r.b]));
const accepted=new Map();
function fit(x,z,yaw,width){
 const paths=roads(x,z,24).filter(r=>!r.walk||r.cycle);
 const homes=buildings(x,z,6),ponds=water(x,z,6),streams=rivers(x,z,18),furniture=props(x,z,7);
 const nearby=all(x,z,7).map(p=>accepted.get(p)).filter(Boolean);
 const halfWidth=width/2,halfDepth=.32;
 const site={x,z,yaw,halfWidth,halfDepth};
 const cuts=(a,b,pad)=>rackIntersectsSegment(site,a,b,pad);
 const crosses=p=>inside(site.x,site.z,p)||p.some((a,i)=>cuts(a,p[(i+1)%p.length],.045));
 const clear=()=>{
  if(paths.some(r=>cuts(r.a,r.b,r.w/2+.09)))return false;
  if(homes.some(h=>crosses(h.p))||ponds.some(crosses)||streams.some(r=>cuts(r.a,r.b,r.width/2+.14)))return false;
  if(furniture.some(p=>cuts([p.x,p.z],[p.x,p.z],p.pad??(p.crown?.21:.16))))return false;
  return !nearby.some(p=>cuts(p.left,p.right,.34));
 };
 if(!clear()){
  const path=paths.find(r=>cuts(r.a,r.b,r.w/2+.09));
  const [u,v]=path?nearestPoint([x,z],path.a,path.b):[x-Math.sin(yaw),z-Math.cos(yaw)];
  const axis=Math.atan2(z-v,x-u);
  let ok=false;
  search:for(const d of [.24,.48,.76,1,1.3,1.6,2]){
   for(const step of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
    const a=axis+step*Math.PI/6;
    site.x=round(x+d*Math.cos(a));site.z=round(z+d*Math.sin(a));
    if(clear()){ok=true;break search;}
   }
  }
  if(!ok)return;
 }
 const dx=halfWidth*Math.cos(yaw),dz=-halfWidth*Math.sin(yaw);
 return {...site,left:[site.x-dx,site.z-dz],right:[site.x+dx,site.z+dz]};
}
for(const seat of seats){
 const {id,x,z}=seat,node=Number(id.split('/')[1]);
 const recent=tags[node];
 const t=recent&&Math.hypot(x-recent.x,z-recent.z)<.5?{...seat.tags,...recent}:seat.tags;
 const material=t.material,stone=['stone','concrete','marble','granite'].includes(material);
 const style=(stone?2:['metal','steel'].includes(material)?4:0)+(t.backrest==='no'?1:0);
 // Kit front is local -Z. Prefer an explicit direction, then face the
 // nearest pedestrian surface. A parallel row strongly constrains yaw.
 let yaw=0,best=24,found=false;
 for(const road of roads(x,z,25)){
  const [u,v]=nearestPoint([x,z],road.a,road.b);
  const d=Math.hypot(x-u,z-v);
  if(d<.05||d+(road.walk?0:6)>=best)continue;
  best=d+(road.walk?0:6);found=true;
  const dx=road.b[0]-road.a[0],dz=road.b[1]-road.a[1];
  yaw=Math.atan2(-dz,dx);
  if(Math.sin(yaw)*(x-u)+Math.cos(yaw)*(z-v)<0)yaw+=Math.PI;
 }
 let pair,spacing=Infinity;
 for(const p of all(x,z,8)){
  const d=Math.hypot(x-p.x,z-p.z);
  if(p!==seat&&d<spacing){spacing=d;pair=p;}
 }
 if(t.direction!==undefined&&Number.isFinite(Number(t.direction))){
  yaw=-Number(t.direction)*Math.PI/180;stats.direction++;
 }else if(pair&&spacing<5.5&&spacing>.1){
  const along=Math.atan2(z-pair.z,pair.x-x);
  if(!found||Math.abs(Math.cos(yaw-along))>.68){
   yaw=along+(Math.cos(yaw-along)<0?Math.PI:0);stats.row++;
  }else stats.path++;
 }else if(found)stats.path++;
 else stats.other++;
 const nominal=Math.min(1.96,Math.max(.72,Number(t.seats)*.53||(stone?1.84:1.65)));
 const length=Math.max(.55,Math.min(nominal,spacing-.13));
 if(length<nominal)stats.shortened++;
 const angle=round(Math.atan2(Math.sin(yaw),Math.cos(yaw)),4);
 const placed=fit(x,z,angle,round(length));
 if(!placed){stats.omitted++;continue;}
 if(x!==placed.x||z!==placed.z)stats.moved++;
 accepted.set(seat,placed);
 records.push([node,placed.x,placed.z,angle,Math.round(length*100),style,Math.round(pavementHeight(placed.x,placed.z)*100)]);
}
if(records.some(r=>r.some(n=>!Number.isFinite(n))))throw Error('Invalid seat');
console.log({...stats,total:records.length,styles:Object.fromEntries(styles.map((s,i)=>[s,records.filter(r=>r[5]===i).length])),lampCount:LAMPS.length,mapped:LAMPS.filter(p=>p.sourceNodeId).length,crowns:LAMPS.filter(p=>p.style==='lana-boulevard-crown').length});
const heading='// Generated by compileBenchDetails.mjs. © OpenStreetMap contributors, ODbL 1.0.\n// [node, x, z, yaw, width cm, finish, pavement cm]\nexport const BENCH_INPUT = [\n';
const footer=`
import {BENCH_WALK_FITS} from './benchWalkData.mjs';
export const BENCHES = BENCH_INPUT.slice();
for(const [slot,id,oldX,oldZ,x,z,height] of BENCH_WALK_FITS){
  const row=BENCH_INPUT[slot];
  if(row?.[0]===id&&row[1]===oldX&&row[2]===oldZ)BENCHES[slot]=[id,x,z,row[3],row[4],row[5],height];
}
`;
writeFileSync(process.argv[4]??new URL('../../src/games/tirana-neighbourhood/benchSites.mjs',import.meta.url),heading+records.map(r=>JSON.stringify(r)).join(',\n')+'\n];\n'+footer);
if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify({
 benches:records.map(([,x,z,yaw,,style])=>[x,z,styles[style],yaw]),
 lamps:LAMPS.map(p=>[round(p.x),round(p.z),p.sourceNodeId?'mapped':p.style==='lana-boulevard-crown'?'crown':'estimated',round(p.yaw,4)])
}));
