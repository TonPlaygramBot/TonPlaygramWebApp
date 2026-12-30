import {parkWaterMask} from './lakeCycleways.mjs';
// © OpenStreetMap contributors, ODbL. Albania extract and projection in
// docs/tirana-central-cycleways.md. Keep the traffic graph and source snapshot intact.
import {bounds,inside} from '../tirana-city-completion/placementCore.mjs';
import {pavementFrame} from '../tirana-environment/pavementFinish.mjs';
import {reviewedSurface} from '../tirana-environment/reviewedSurface.mjs';
import {generatedPavingRing,streamedRoadBends,roadRing} from '../tirana-environment/roadSurfaceCore.mjs';
import {segmentDistance} from './roadDetailCore.mjs';
import {BUS_STOPS} from '../tirana-street-life/transitData.mjs';
import {CITY_COMPLETION} from '../tirana-city-completion/data.mjs';
import {CITY_SOURCE} from '../tirana-city-source/sourceData.mjs';

const way='way/1569568051';
const points=[[476.8,-193.11],[469.25,-187.83],[449.63,-180.94],[350.24,-152.74],[268.34,-128.93]];
const nodes=['11182219605','14298073679','14298073680','14298073681','14298073682'];
const tags={highway:'cycleway',lanes:'2',smoothness:'good',surface:'asphalt'};
const replaced=new Set(['4659334457','11182219618','5291859725','2488150010','5151756055']);
export function reconcileCycling(segments){
 const result=segments.filter(s=>!(s.way==='way/174414678'&&s.kind==='lane'&&s.side===1&&replaced.has(s.nodes[0])));
 if(!result.some(s=>s.way===way))for(let i=1;i<points.length;i++){
  result.push({a:points[i-1],b:points[i],way,nodes:nodes.slice(i-1,i+1),tags,kind:'path',
   width:2.4,widthAccuracy:'estimated',side:0,oneway:0,surface:'asphalt',evidence:'osm-cycleway-centreline'});
 }
 return result;
}

// Independently traced, ground-level asphalt paths only. No side inferred
// from a street name. Short junction links retain their existing markings.
const detailed=new Set([way,'way/670005929','way/733619423','way/670005947',
 'way/674375224','way/674375220','way/1056181380','way/459034659','way/727041327']);
export const detailedPath=s=>(s.district||detailed.has(s.way))&&s.kind==='path'&&s.surface==='asphalt';

// A skewed apron corner can project 1.9 m in both directions.
const apronReach=Math.SQRT2*1.9;
const boundsOfRoad=r=>[Math.min(r.a[0],r.b[0])-r.w/2-apronReach,Math.min(r.a[1],r.b[1])-r.w/2-apronReach,
 Math.max(r.a[0],r.b[0])+r.w/2+apronReach,Math.max(r.a[1],r.b[1])+r.w/2+apronReach];
const area=p=>p.reduce((a,[x,z],i)=>{const b=p[(i+1)%p.length];return a+x*b[1]-z*b[0];},0);
const visible=p=>p.length>=3&&Math.abs(area(p))>1e-6;
const lerp=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));

// Each tile keeps (world x, world z, across, chainage). Split at the actual
// sidewalk boundary, preserving UVs on BOTH sides of the step. Painting a
// single sloped quad from one height to the other buries half of the arrows.
function claim(polygon,ring,outside){
 for(let i=0;i<ring.length&&polygon.length>=3;i++){
  const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length];
  const side=p=>(v-z)*(p[0]-x)-(u-x)*(p[1]-z);
  const keep=[],cut=[];
  for(let j=0;j<polygon.length;j++){
   const a=polygon[j],b=polygon[(j+1)%polygon.length],d=side(a),e=side(b);
   (d>=0?keep:cut).push(a);
   if((d>=0)!==(e>=0)){const hit=lerp(a,b,d/(d-e));keep.push(hit);cut.push(hit);}
  }
  if(visible(cut))outside.push(cut);
  polygon=keep;
 }
 return polygon;
}
function frame(s){
 const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],length=Math.hypot(dx,dz);
 return {...s,length,ux:dx/length,uz:dz/length};
}
function join(s,p,node,other){
 if(!p||s.nodes[node]!==p.nodes[other])return [-s.uz,s.ux];
 const scale=1+s.ux*p.ux+s.uz*p.uz;
 return scale>1?[-(s.uz+p.uz)/scale,(s.ux+p.ux)/scale]:[-s.uz,s.ux];
}

export function cyclePaths(segments){
 const paths=new Map();
 for(const s of segments)if(detailedPath(s)){
  if(!paths.has(s.way))paths.set(s.way,[]);
  paths.get(s.way).push(frame(s));
 }
 return Array.from(paths,([way,sections])=>({way,sections,park:sections[0].park,shared:sections[0].shared,district:!!sections[0].district,twoWay:sections[0].oneway===0,
  box:bounds(sections.flatMap(s=>[s.a,s.b]))}));
}

// Keep the work around actual centre lines. A single 1.8 km diagonal path
// would otherwise retain every street and building in its enclosing rectangle.
function corridorCells(paths){
 const cells=new Set(),key=(x,z)=>x*65536+z;
 for(const path of paths)for(const s of path.sections){
  const x0=Math.floor((Math.min(s.a[0],s.b[0])-10)/32),x1=Math.floor((Math.max(s.a[0],s.b[0])+10)/32);
  const z0=Math.floor((Math.min(s.a[1],s.b[1])-10)/32),z1=Math.floor((Math.max(s.a[1],s.b[1])+10)/32);
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)cells.add(key(x,z));
 }
 return ([a,b,c,d])=>{
  const x1=Math.floor(c/32),z1=Math.floor(d/32);
  for(let x=Math.floor(a/32);x<=x1;x++)for(let z=Math.floor(b/32);z<=z1;z++)
   if(cells.has(key(x,z)))return true;
  return false;
 };
}
export function pathDistance(path,viewer,radius){
 const [l,t,r,b]=path.box;
 if(viewer.x<l-radius||viewer.x>r+radius||viewer.z<t-radius||viewer.z>b+radius)return Infinity;
 let distance=Infinity;
 for(const segment of path.sections)
  distance=Math.min(distance,segmentDistance(viewer.x,viewer.z,segment.a,segment.b));
 return distance;
}

// Indexing all populated districts in one generator step causes a stall on
// approach. Bound this part of the shared scheduler just like the geometry.
function* cycleIndex(items,box){
 const cells=new Map();
 function visit(a,b,c,d,accept){
  const x1=Math.floor(c/24),z1=Math.floor(d/24);
  for(let x=Math.floor(a/24);x<=x1;x++)for(let z=Math.floor(b/24);z<=z1;z++)accept(x*65536+z);
 }
 for(let i=0;i<items.length;i++){
  if(i%192===0)yield;
  const item=items[i];
  visit(...box(item),key=>{
   const cell=cells.get(key);
   if(cell)cell.push(item);else cells.set(key,[item]);
  });
 }
 return (x,z,pad=0)=>{
  const found=new Set();
  visit(x-pad,z-pad,x+pad,z+pad,key=>{
   const rows=cells.get(key);
   if(rows)for(const item of rows)found.add(item);
  });
  return [...found];
 };
}

// Match the actual raised side even if the way is reversed. Positive
// normal (first two vertices) is right. The asphalt mask wins at the
// centre, so a shared midpoint also works on a skewed cap.
function raisedMask(r,bends){
 const f=pavementFrame(reviewedSurface(r));
 if(f?.profile!==1)return null;
 const ring=generatedPavingRing(r,bends);
 if(!ring||f.left&&f.right)return ring;
 const [a,b,c,d]=ring,start=lerp(a,d,.5),end=lerp(b,c,.5);
 return f.right?[a,b,end,start]:[start,end,c,d];
}

export function* cycleContext(world,paths,paint,transit=[],cycles=[]){
 const [x0,z0,x1,z1]=bounds(paths.flatMap(p=>p.sections.flatMap(s=>[s.a,s.b])));
 const local=([a,b,c,d])=>c>x0-8&&d>z0-8&&a<x1+8&&b<z1+8;
 const roads=[],buildings=[],crossings=[];
 // Tighten the prefilter to the individual path bounds before allocating
 // apron masks. Work in batches under the common city streaming allowance.
 const near=corridorCells(paths),bends=yield* streamedRoadBends(world.roads);
 for(let i=0;i<world.roads.length;i++){
  if(i%512===0)yield;
  const r=world.roads[i];
  if(r.bridge||r.tunnel)continue;
  const reach=r.w/2+10;
  if(Math.max(r.a[0],r.b[0])<x0-reach||Math.min(r.a[0],r.b[0])>x1+reach||
    Math.max(r.a[1],r.b[1])<z0-reach||Math.min(r.a[1],r.b[1])>z1+reach)continue;
  const box=boundsOfRoad(r);
  if(!local(box)||!near(box))continue;
  roads.push({a:r.a,b:r.b,w:r.w,walk:r.walk,tags:r.tags,way:r.way,
   asphalt:r.walk?null:roadRing(r,r.w+.04,.1,bends),apron:raisedMask(r,bends)});
 }
 for(let i=0;i<world.buildings.length;i++){
  if(i%256===0)yield;
  const b=world.buildings[i];
  if(b.p.length&&b.p.some(p=>p[0]>x0-100&&p[0]<x1+100&&p[1]>z0-100&&p[1]<z1+100)&&near(bounds(b.p)))buildings.push(b);
 }
 for(let i=0;i<paint.length;i++){
  if(i%1024===0)yield;
  const p=paint[i];
  if((p.kind==='crossing-bed'||p.kind==='mapped-zebra'||p.kind==='way-zebra'||p.kind==='node-zebra'||p.kind==='marked-walk'||p.kind==='road-bump'||p.kind==='rumble-strip'||p.kind==='stop'||p.kind==='stop-stencil'||p.kind==='yield-stencil')&&
     near([p.x-12,p.z-12,p.x+12,p.z+12]))crossings.push({...p,radius:Math.hypot(p.w,p.d)/2});
 }
 const fixtures=[];
 if(paths.some(p=>p.district)){
  const protect=(x,z,radius)=>{
   if(near([x-radius,z-radius,x+radius,z+radius]))fixtures.push({x,z,radius});
  };
  for(const p of BUS_STOPS)protect(p.x,p.z,p.shelter?2.65:.72);
  for(const [,x,z,,kind] of transit)protect(x,z,kind==='shelter'?2.15:kind==='rack'?1.45:.72);
  let i=0;
  for(const p of CITY_COMPLETION.fixtures){
   if(i++%512===0)yield;
   protect(p.x,p.z,p.kind==='waste_container'?1.04:.43);
  }
  for(const p of CITY_COMPLETION.trees){
   if(i++%512===0)yield;
   protect(p.x,p.z,.55);
  }
  for(const p of CITY_SOURCE.trees){
   if(i++%512===0)yield;
   protect(p.p[0],p.p[1],.55);
  }
 }
 const circle=p=>[p.x-p.radius,p.z-p.radius,p.x+p.radius,p.z+p.radius];
 return {
  water:paths.some(p=>p.park)?parkWaterMask(world):undefined,
  obstructions:yield* cycleIndex(fixtures,circle),
  adjacent:yield* cycleIndex(cycles.filter(s=>!s.district),s=>boundsOfRoad({...s,w:s.width})),
  roads:yield* cycleIndex(roads,boundsOfRoad),
  buildings:yield* cycleIndex(buildings,b=>bounds(b.p)),
  crossings:yield* cycleIndex(crossings,circle)
 };
}

// 9 Katëshet: the mapped point for the shelter is on its front edge.
// Reserve the bench, canopy and boarding area. Nearby fixtures retain their
// actual owners and positions. These visual envelopes include kerb clearance.
function stopClearances(){
 const stops=BUS_STOPS.filter(p=>p.id==='node/5295459711').map(p=>({...p,radius:2.65}));
 const bins=CITY_COMPLETION.fixtures.filter(p=>p.id==='node/13206407104'||p.id==='node/13206407106'||
   p.id==='node/13206407107'||p.id==='node/4637479327').map(p=>({...p,radius:p.kind==='waste_container'?1.04:.43}));
 const trees=CITY_SOURCE.trees.filter(t=>t.id==='node/4643945991'||t.id==='node/4643945992'||
   t.id==='node/4643945993'||t.id==='node/13206407105').map(t=>({x:t.p[0],z:t.p[1],radius:.88}));
 return [...stops,...bins,...trees];
}
function nearFurniture(p,tile){
 return inside(p.x,p.z,tile)||tile.some((a,i)=>segmentDistance(p.x,p.z,a,tile[(i+1)%4])<p.radius+.2);
}

export function* buildCyclePath(path,context,blocked=()=>false,roadY=.09,reviewedSection){
 const positions=[],uv=[],kerbs=[],finish=reviewedSection?[]:undefined;
 let reviewed=0;
 const furniture=path.way==='way/670005929'?stopClearances():[];
 let chain=0,skipped=0,tiles=0,run=0,start=0;
 // A painted symbol is almost four metres long. Phase the 20 m repeat
 // once per uninterrupted strip so a driveway never cuts an arrow in half.
 // Tiny fragments between gaps get edge lines and no partial symbol.
 function closeRun(end){
  if(!path.district||run===uv.length)return;
  const length=end-start;
  const groups=length<6?0:Math.max(1,Math.round(length/20));
  const offset=(groups%2?.5:0)-(start+end)/40;
  for(let i=run+1;i<uv.length;i+=2)uv[i]+=offset;
  run=uv.length;
 }
 function emit(p,y){
  if(!visible(p))return;
  for(let i=2;i<p.length;i++){
   // Coincident cap intersections can duplicate a vertex. A whole clipped
   // polygon can have area while one triangle of its fan has none.
   const a=p[0],b=p[i-1],c=p[i];
   if((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])>=-1e-9)continue;
   const f=Math.fround,x0=f(a[0]),z0=f(a[1]);
   if((f(b[0])-x0)*(f(c[1])-z0)-(f(c[0])-x0)*(f(b[1])-z0)>=0)continue;
   for(const [x,z,u,v] of [a,b,c]){
    positions.push(x,y,z);uv.push(u,v/20);
    if(finish)finish.push(reviewed);
   }
  }
 }
 for(const [index,s] of path.sections.entries()){
  reviewed=reviewedSection?.(s)?1:0;
  const {length,ux,uz,width}=s,half=width/2;
  const left=join(s,path.sections[index-1],0,1),right=join(s,path.sections[index+1],1,0);
  const count=Math.ceil(length/2),step=length/count;
  const edge=(t,side)=>{
   const [x,z]=lerp(s.a,s.b,t),[nx,nz]=lerp(left,right,t);
   return [x+nx*side*half,z+nz*side*half,(side+1)/2,chain+length*t];
  };
  for(let j=0;j<count;j++){
   if(j%8===0)yield;
   const d=(j+.5)*step,x=s.a[0]+ux*d,z=s.a[1]+uz*d;
   const tile=[edge(j/count,1),edge((j+1)/count,1),edge((j+1)/count,-1),edge(j/count,-1)];
   const pad=Math.max(...tile.map(([a,b])=>Math.hypot(x-a,z-b)))+.24;
   const roads=context.roads(x,z,pad+5).filter(r=>segmentDistance(x,z,r.a,r.b)<r.w/2+pad+5);
   const across=r=>Math.abs((r.b[0]-r.a[0])*uz-(r.b[1]-r.a[1])*ux)>.5*Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
   // Additional corridors use the original physical positions, including
   // on roads with a second, previously rendered lane. Leave a gap at
   // street furniture or an older lane rather than painting both.
   // Leave the existing surface exposed at other paths, road margins
   // and water. Keep the entire tile clear, including the outside of bends.
   if((path.park&&(context.water(x,z,pad)||roads.some(r=>r.way!==s.archiveWay&&
     segmentDistance(x,z,r.a,r.b)<r.w/2+pad+(r.walk?0:1.9))))||(path.district&&(
    context.obstructions(x,z,pad).some(p=>nearFurniture(p,tile))||
    context.adjacent(x,z,pad).some(p=>segmentDistance(x,z,p.a,p.b)<p.width/2+pad)
   ))||furniture.some(p=>nearFurniture(p,tile))||blocked(x,z,pad)||context.crossings(x,z,pad+1.3).some(c=>Math.hypot(x-c.x,z-c.z)<c.radius+pad+1.3)||
    context.buildings(x,z,pad).some(b=>inside(x,z,b.p,b.holes)||b.p.some((a,i)=>segmentDistance(x,z,a,b.p[(i+1)%b.p.length])<pad))||
    roads.some(r=>(!r.walk||r.tags?.footway==='crossing')&&across(r)&&segmentDistance(x,z,r.a,r.b)<r.w/2+pad+.6)){
    closeRun(chain+j*step);skipped++;continue;
   }
   if(run===uv.length)start=chain+j*step;
   tiles++;
   // The paint must win against the existing shoulder stripe. Do not
   // cover a crossing. Road masks take precedence over front pavements.
   let pending=[tile];
   for(const key of ['asphalt','apron'])for(const r of roads){
    if(!pending.length||!r[key]||segmentDistance(x,z,r.a,r.b)>r.w/2+pad+apronReach)continue;
    const outside=[];
    for(const p of pending)emit(claim(p,r[key],outside),key==='asphalt'?roadY+.021:.235);
    pending=outside;
   }
   for(const p of pending)emit(p,Math.max(.075,roadY)+.008);

   // Low, broken visual edging only where a parallel carriageway leaves
   // room. Clear pedestrian accesses, service drives and the race ribbon.
   if(path.park||step<1.3||j===0||j===count-1||roads.some(r=>across(r)&&segmentDistance(x,z,r.a,r.b)<r.w/2+pad+2))continue;
   const parallel=roads.filter(r=>r.asphalt&&!across(r));
   if(!parallel.length)continue;
   const margin=(a,b)=>Math.min(...parallel.map(r=>segmentDistance(a,b,r.a,r.b)-r.w/2));
   const side=margin(x-uz,z+ux)<margin(x+uz,z-ux)?1:-1;
   const kx=x-uz*side*(half+.11),kz=z+ux*side*(half+.11);
   const samples=[-.47,0,.47].map(f=>margin(kx+ux*step*f,kz+uz*step*f));
   if(path.district&&context.obstructions(kx,kz,step/2+.3).some(p=>Math.hypot(kx-p.x,kz-p.z)<p.radius+step/2+.12))continue;
   if(Math.min(...samples)<.3||Math.max(...samples)>3.8||blocked(kx,kz,step/2+.1))continue;
   // Avoid bridging the outer edge of the sidewalk with a floating kerb.
   if(Math.min(...samples)<2.05&&Math.max(...samples)>1.75)continue;
   const raised=parallel.some(r=>r.apron&&inside(kx,kz,r.apron));
   kerbs.push({x:kx,z:kz,y:raised ? .23 : .075,yaw:Math.atan2(ux,uz),length:step-.22});
  }
  chain+=length;
 }
 closeRun(chain);
 return {positions,uv,kerbs,skipped,tiles,...(finish?{finish}:null)};
}
