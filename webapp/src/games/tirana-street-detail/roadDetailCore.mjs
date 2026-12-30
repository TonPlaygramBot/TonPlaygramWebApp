import {roadBendCaps,staticRoadBends} from '../tirana-environment/roadSurfaceCore.mjs';
import {cycleShoulders,meetEdges} from './paintJoins.mjs';
import {roadBands} from './roadBands.mjs';
import {PAINTED_CROSSINGS} from './nodeZebraData.mjs';
import {priorityMarks} from './priorityMarks.mjs';
import {nodeZebras,footprint,trimPaint,touchesCrossing} from './nodeZebras.mjs';
import {taggedCrossings} from './taggedCrossings.mjs';
import {mappedBoulevardZebras} from './mappedBoulevardZebras.mjs';
import {trackSurface} from '../kartroyale/tyreBarrierCore.mjs';
/** Decoration in the unchanged city metre frame. Dimensions are authored,
 * not surveyed Tirana infrastructure. No road is moved or widened. */
export const POST_RADIUS=.17, POST_HEIGHT=.78;
const PROFILES=Object.freeze({
  fps:Object.freeze({roadY:.09,postY:.23,skipPaint:Object.freeze(['center','zebra','stop'])}),
  street:Object.freeze({roadY:.09,postY:.07,skipPaint:Object.freeze(['center'])}),
  racing:Object.freeze({roadY:.03,postY:.02,skipPaint:Object.freeze([])})
});
export function streetDetailProfile(profile){const p=PROFILES[profile];if(!p)throw Error('Unknown street rendering profile');return p;}

const finite=Number.isFinite;
const point=p=>Array.isArray(p)&&p.length>=2&&finite(p[0])&&finite(p[1]);
export function segmentDistance(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l)):0;return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);}

// The label and its approach belong to the road. Its physical support
// belongs on the verge, including when the cycle track uses the old apron.
// Apply once, before indexing and race exclusions. Never edit source rows.
export function cycleClearMount(row,tracks,paired=false){
 const x=row[1],z=row[2];
 let nearest,range=Infinity;
 for(const t of tracks??[]){
  const {a,b}=t;
  if(x<Math.min(a[0],b[0])-3||x>Math.max(a[0],b[0])+3||
     z<Math.min(a[1],b[1])-3||z>Math.max(a[1],b[1])+3)continue;
  const d=segmentDistance(x,z,a,b);
  if(d<range){range=d;nearest=t;}
 }
 // Twin guide posts straddle the centre of their panel by 0.86 m.
 if(!nearest||range>nearest.width/2+(paired?1.15:.20))return {row,x,z};
 const {a,b,side,width}=nearest;
 const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
 if(!len)return {row,x,z};
 const nx=-dz*side/len,nz=dx*side/len;
 const move=width/2+(paired?1.51:.46)-(x-a[0])*nx-(z-a[1])*nz;
 return {row,x:x+move*nx,z:z+move*nz};
}

function inside(x,z,p){let yes=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const freeze=a=>Object.freeze(a.map(v=>Object.freeze(v)));
/** Explicit OSM tags take precedence. The legacy snapshot has no cycleway tags;
 * the two Lana boulevards may use a labelled river-side authored approximation.
 * A named road alone never establishes the side of a cycle lane. */
export function cyclingSide(r,river=[]){
  const yes=v=>['lane','track','opposite_lane','opposite_track'].includes(v);
  if(r.cycle||r.highway==='cycleway')return {sides:[0],evidence:'source-tag',width:Math.min(2.2,r.w||2)};
  if(r.walk)return null;
  const sides=[];
  if(yes(r.cyclewayRight||r['cycleway:right']))sides.push(1);
  if(yes(r.cyclewayLeft||r['cycleway:left']))sides.push(-1);
  if(sides.length)return {sides,evidence:'source-tag',width:1.4};
  if(r.cycleway==='no'||r.bicycle==='no')return null;
  const name=normalize(r.name);
  if(!/bajram curri|gjergj fishta/.test(name)||(r.w||0)<8)return null;
  const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2,dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz);
  if(length<1)return null;
  let best=Infinity,side=0;
  for(const w of river)for(let i=1;i<(w.line?.length||0);i++){
    const d=segmentDistance(x,z,w.line[i-1],w.line[i]);if(d>=best||d>45||d<(r.w||0)/2+3)continue;
    const right=segmentDistance(x-dz/length,z+dx/length,w.line[i-1],w.line[i]);
    best=d;side=right<d?1:-1;
  }
  return side?{sides:[side],evidence:'authored-lana-corridor',width:1.4}:null;
}
// Boolean clearance queries are made at two-metre intervals. Stop at
// the first hit without allocating a Set and an array for every sample.
// Only pure predicates use this path; a shape can cross several cells.
function clearanceTest(items,bounds,hit){
  const bins=new Map(),cell=32;
  for(const item of items){
    const [x0,z0,x1,z1]=bounds(item);
    for(let x=Math.floor(x0/cell);x<=Math.floor(x1/cell);x++){
      let row=bins.get(x);
      if(!row)bins.set(x,row=new Map());
      for(let z=Math.floor(z0/cell);z<=Math.floor(z1/cell);z++){
        const bin=row.get(z);
        if(bin)bin.push(item);else row.set(z,[item]);
      }
    }
  }
  return (x,z,pad=0)=>{
    for(let i=Math.floor((x-pad)/cell);i<=Math.floor((x+pad)/cell);i++){
      const row=bins.get(i);
      if(!row)continue;
      for(let j=Math.floor((z-pad)/cell);j<=Math.floor((z+pad)/cell);j++){
        const bin=row.get(j);
        if(!bin)continue;
        for(const item of bin)if(hit(item,x,z,pad))return true;
      }
    }
    return false;
  };
}
function footprintBounds({p}){
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const [x,z] of p){
    x0=Math.min(x0,x);z0=Math.min(z0,z);
    x1=Math.max(x1,x);z1=Math.max(z1,z);
  }
  return {p,x0,z0,x1,z1};
}
function nearFootprint({p,x0,z0,x1,z1},x,z,pad){
  if(x<x0-pad||x>x1+pad||z<z0-pad||z>z1+pad)return false;
  if(inside(x,z,p))return true;
  for(let i=0;i<p.length;i++)if(segmentDistance(x,z,p[i],p[(i+1)%p.length])<pad)return true;
  return false;
}
// All consumers read the result. Index repeated references once so that a
// point query can borrow its bucket without building a Set or copying hits.
function gridIndex(items,bounds,cell=32){
  const columns=new Map(),empty=[];
  for(const item of new Set(items)){
    const b=bounds(item);
    if(!b.every(finite))continue;
    for(let i=Math.floor(b[0]/cell);i<=Math.floor(b[2]/cell);i++){
      let column=columns.get(i);
      if(!column)columns.set(i,column=new Map());
      for(let j=Math.floor(b[1]/cell);j<=Math.floor(b[3]/cell);j++){
        const bucket=column.get(j);
        if(bucket)bucket.push(item);
        else column.set(j,[item]);
      }
    }
  }
  return (x,z,pad=0)=>{
    const x0=Math.floor((x-pad)/cell),x1=Math.floor((x+pad)/cell);
    const z0=Math.floor((z-pad)/cell),z1=Math.floor((z+pad)/cell);
    if(x0===x1&&z0===z1)return columns.get(x0)?.get(z0)??empty;
    // Wider crossing and race checks still visit X then Z in source order.
    const hits=new Set();
    for(let i=x0;i<=x1;i++){
      const column=columns.get(i);
      if(!column)continue;
      for(let j=z0;j<=z1;j++){
        const bucket=column.get(j);
        if(bucket)for(const item of bucket)hits.add(item);
      }
    }
    return [...hits];
  };
}
export function ribbonExclusion(track){
  if(!track||!Array.isArray(track.points)||track.points.length<2||!finite(track.width)||track.width<=0)throw Error('Valid race ribbon required');
  const points=track.points.map(p=>Array.isArray(p)?[p[0],p[1]]:[p.x,p.z]);if(!points.every(point))throw Error('Invalid race point');
  const segments=points.map((a,i)=>({a,b:points[(i+1)%points.length],width:Math.max(track.points[i].width||track.width,track.points[(i+1)%points.length].width||track.width)})),width=track.width;
  const near=gridIndex(segments,s=>[Math.min(s.a[0],s.b[0])-width/2,Math.min(s.a[1],s.b[1])-width/2,Math.max(s.a[0],s.b[0])+width/2,Math.max(s.a[1],s.b[1])+width/2]);
  const normalized=Array.isArray(track.points[0])?{...track,points:points.map(p=>({x:p[0],z:p[1]}))}:track;
  const surface=points.length>=3?trackSurface(normalized):null;
  return (x,z,pad=0)=>{if(![x,z,pad].every(finite)||pad<0)return true;return near(x,z,pad+1).some(s=>segmentDistance(x,z,s.a,s.b)<s.width/2+pad+1)||!!surface&&surface.clearance(x,z,pad+1.01)<pad+1;};
}
const edgeInset=.18,edgeWidth=.11;
const ordinaryEnds=[1,1];
// Trim the two white shoulders independently at proven, same-grade junctions.
// A visual crossing or a nearby driveway without a shared node is insufficient.
function edgeEnds(near,r,start,ux,uz){
  const node=start?r.nodeA:r.nodeB,origin=start?r.a:r.b;
  if(node==null||Number(r.layer||0)!==0)return ordinaryEnds;
  let junction=0,ends=ordinaryEnds;
  for(const branch of near(origin[0],origin[1])){
    if(branch===r||branch.walk||branch.cycle||branch.bridge||branch.tunnel||Number(branch.layer||0)!==0)continue;
    const forward=branch.nodeA===node;
    if(!forward&&branch.nodeB!==node)continue;
    const a=forward?branch.a:branch.b,b=forward?branch.b:branch.a;
    if(a[0]!==origin[0]||a[1]!==origin[1])continue;
    junction++;
    if(r.way!=null&&r.way===branch.way)continue;
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(!length)continue;
    const side=(ux*dz-uz*dx)/length,across=Math.abs(side);
    const offset=r.w/2-edgeInset;
    if(across<.75||length*across<offset)continue;
    // Intersect the edge line with the branch strip. Keep the existing
    // metre of clear space at each endpoint; never skip an isolated interval.
    const along=(ux*dx+uz*dz)/length*(start?1:-1);
    const half=branch.w/2+Math.abs(along)*edgeWidth/2;
    const end=(offset*along+half)/across;
    if(end<=1||offset*along-half>across||offset*across+end*along>length)continue;
    if(ends===ordinaryEnds)ends=[1,1];
    const index=side>0?1:0;
    ends[index]=Math.max(ends[index],end);
  }
  // A two-segment bend is not a side-road opening.
  return junction>=2?ends:ordinaryEnds;
}
export function buildRoadDetails(world,{signals=[],river=[],exclude=()=>false,includeCycling=true,includePosts=true,includeCenter=true,staticNetwork=false,priority}={}){
  const roads=(world.roads||[]).filter(r=>point(r.a)&&point(r.b)&&finite(r.w)&&r.w>0&&r.w<=80&&Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])<10000);
  const buildings=(world.buildings||[]).filter(b=>Array.isArray(b.p)&&b.p.length>=3&&b.p.every(point));
  const masks=signals.filter(s=>[s.x,s.z,s.yaw,s.width].every(finite)&&s.width>1);
  const blocked=clearanceTest(masks,s=>[s.x-s.width/2-10,s.z-s.width/2-10,s.x+s.width/2+10,s.z+s.width/2+10],
    (s,x,z,pad)=>Math.hypot(s.x-x,s.z-z)<s.width/2+5+pad);
  const nearBuilding=clearanceTest(buildings.map(footprintBounds),b=>[b.x0-2,b.z0-2,b.x1+2,b.z1+2],nearFootprint);
  const occupied=(x,z,pad=.3)=>nearBuilding(x,z,pad);
  const roadNear=gridIndex(roads,r=>[Math.min(r.a[0],r.b[0])-r.w/2-2,Math.min(r.a[1],r.b[1])-r.w/2-2,Math.max(r.a[0],r.b[0])+r.w/2+2,Math.max(r.a[1],r.b[1])+r.w/2+2]);
  const decals=[],posts=[],keys=new Set(),cycles=[];
  const add=(kind,x,z,w,d,yaw,extra={})=>{if(![x,z,w,d,yaw].every(finite)||w<=0||d<=0||exclude(x,z,Math.hypot(w,d)/2))return;decals.push({kind,x,z,w,d,yaw,...extra});};
  // Preserve the exact existing SIGNALS crosswalk layout in the two city modes.
  for(const [index,s] of masks.entries()){
    const ux=Math.sin(s.yaw),uz=Math.cos(s.yaw),rx=uz,rz=-ux;
    // Each approach has its own crossing, including at multi-arm junctions.
    // An excluded bar must not leave a partial run at the shop boundary.
    const before=decals.length,part={signal:s.id??index};
    let expected=2;
    add('crossing-bed',s.x-ux*2.1,s.z-uz*2.1,s.width-.4,2.7,s.yaw,part);
    for(let d=-s.width/2+.4;d<s.width/2-.2;d+=.95){
      add('zebra',s.x+rx*d-ux*2.1,s.z+rz*d-uz*2.1,.48,2.6,s.yaw,part);
      expected++;
    }
    add('stop',s.x+rx*s.width*.25+ux*.75,s.z+rz*s.width*.25+uz*.75,s.width/2-.3,.28,s.yaw,part);
    if(decals.length-before!==expected)decals.length=before;
  }
  const boulevardPaint=mappedBoulevardZebras(world.origin,roadNear,blocked,occupied);
  for(const {kind,x,z,w,d,yaw,evidence} of boulevardPaint)add(kind,x,z,w,d,yaw,{evidence});
  const crossings=taggedCrossings(roads,roadNear,blocked,occupied,exclude,boulevardPaint);
  decals.push(...crossings);
  const marked=nodeZebras(world.origin,roadNear,blocked,occupied,exclude,[...boulevardPaint,...crossings]);
  decals.push(...marked.bars);
  const boulevardAreas=boulevardPaint.map(footprint);
  const boulevardRoads=new Set(boulevardPaint.flatMap(p=>roadNear(p.x,p.z,3)));
  const crossingZones=[...marked.zones,...boulevardAreas,...crossings.map(footprint),
    ...decals.filter(p=>p.kind==='crossing-bed').map(footprint)];
  const priorityPaint=priority?priorityMarks(priority,roadNear,crossingZones,
    (x,z,r)=>blocked(x,z,r)||exclude(x,z,r)||occupied(x,z,r)):[];
  decals.push(...priorityPaint);
  // Existing controls, arrows and zebra crossings own their surfaces.
  // The extra approaches only fill previously unpainted street sections.
  const reserved=[...boulevardPaint,...crossings,...marked.bars,...priorityPaint];
  if(priority?.arrows)for(const p of priority.arrows)reserved.push({...p,w:1.1,d:3.5});
  const paired=nodeZebras(world.origin,roadNear,blocked,occupied,exclude,reserved,PAINTED_CROSSINGS,true);
  decals.push(...paired.bars);
  crossingZones.push(...paired.zones);
  for(const [r,ends] of paired.ends){
    const original=marked.ends.get(r);
    if(original)for(let i=0;i<2;i++)ends[i]=Math.max(ends[i],original[i]);
    marked.ends.set(r,ends);
  }
  const priorityZones=priorityPaint.map(footprint);
  const bands=roadBands(world.origin,roadNear,(x,z,r)=>blocked(x,z,r)||exclude(x,z,r)||occupied(x,z,r),
    [...crossingZones,...priorityZones],priority?.arrows);
  decals.push(...bands);
  priorityZones.push(...bands.map(p=>p.reserved));
  const paintNearby=gridIndex(decals.filter(p=>p.kind==='mapped-zebra'||p.kind==='way-zebra'||p.kind==='node-zebra'||p.kind==='marked-walk'||p.kind==='road-bump'||p.kind==='rumble-strip'||
    p.kind==='stop-stencil'||p.kind==='yield-stencil'),p=>{
    const span=p.reserved&&p.kind!=='node-zebra'?p.reserved.length+2.8:Math.max(2.6,Math.hypot(p.w,p.d)/2+1.2);
    return [p.x-span,p.z-span,p.x+span,p.z+span];
  });
  // Only the immutable shared network can borrow the pavement bend table.
  // Filtered or edited networks must still compute their own endpoints.
  const bends=staticNetwork&&roads.length===world.roads?.length
    ?staticRoadBends(world.roads):roadBendCaps(roads);
  const cycleSides=cycleShoulders(priority?.cycles);
  const paintStats={samples:0,cycleOwned:0,combined:0,joins:0};
  const protectedEnd=(x,z,pad)=>blocked(x,z,pad)||occupied(x,z,pad)||exclude(x,z,pad)||
    paintNearby(x,z,pad).some(p=>touchesCrossing(p.reserved??footprint(p),{x,z,w:2*pad,d:2*pad,yaw:0}));
  let previous;
  // Keep all original two-metre clearance checks. Coalesce only consecutive
  // surviving edge samples on the same side of a single source segment.
  for(const r of roads){
    const prior=previous;
    previous=undefined;
    const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz);
    if(length<1||r.bridge||r.tunnel||['private','no'].includes(r.access))continue;
    const ux=dx/length,uz=dz/length,rx=-uz,rz=ux,yaw=Math.atan2(dx,dz),cycle=includeCycling?cyclingSide(r,river):null;
    if(cycle)for(const side of cycle.sides)cycles.push({a:[...r.a],b:[...r.b],width:cycle.width,side,evidence:cycle.evidence,name:r.name||''});
    const paint=!r.walk&&r.w>=6&&r.tags?.lane_markings!=='no';
    // The street renderer supplies its own cycle tracks and no posts.
    // Unmarked footpaths need no repeated clearance probes in that case.
    if(!paint&&!cycle&&(!includePosts||r.walk||r.w<8||length<18))continue;
    const from=paint&&edgeEnds(roadNear,r,true,ux,uz),to=paint&&edgeEnds(roadNear,r,false,ux,uz);
    const zebra=paint&&marked.ends.get(r);
    const owned=paint&&cycleSides(r);
    const first=[],last=[];
    function edge(i,x,z,d){
      if(exclude(x,z,Math.hypot(edgeWidth,d)/2))return;
      paintStats.samples++;
      if(owned&(1<<i)){paintStats.cycleOwned++;return;}
      const p=last[i];
      if(p&&p.d+d<=6.000001&&Math.abs(x-p.x-ux*(p.d+d)/2)<1e-6&&Math.abs(z-p.z-uz*(p.d+d)/2)<1e-6){
        p.x+=ux*d/2;p.z+=uz*d/2;p.d+=d;paintStats.combined++;return;
      }
      last[i]={kind:'edge',x,z,w:edgeWidth,d,yaw};
      first[i]??=last[i];decals.push(last[i]);
    }
    for(let d=1;d<length-1;d+=2){
      const take=Math.min(2,length-1-d),x=r.a[0]+ux*(d+take/2),z=r.a[1]+uz*(d+take/2);
      if(blocked(x,z,1)||occupied(x,z))continue;
      if(paint){
        for(let i=0;i<2;i++){
          const left=Math.max(0,Math.max(from[i],zebra?.[0]??0)-d);
          const right=Math.max(0,d+take-length+Math.max(to[i],zebra?.[1]??0));
          const span=take-left-right;
          if(span<=0)continue;
          const offset=(i===0?-1:1)*(r.w/2-edgeInset),shift=(left-right)/2;
          const ex=x+rx*offset+ux*shift,ez=z+rz*offset+uz*shift;
          if(boulevardRoads.has(r)){
            for(const p of trimPaint({x:ex,z:ez,yaw,w:edgeWidth,d:span},boulevardAreas))
              edge(i,p.x,p.z,p.d);
          }else edge(i,ex,ez,span);
        }
        if(includeCenter&&Math.floor(d/4)%2===0&&!paintNearby(x,z).some(p=>
          p.reserved&&p.kind!=='node-zebra'?touchesCrossing(p.reserved,{x,z,w:.12,d:take,yaw}):
          p.kind==='stop-stencil'||p.kind==='yield-stencil'
            ?touchesCrossing(footprint(p),{x,z,w:.12,d:take,yaw})
            :Math.hypot(x-p.x,z-p.z)<2.6))add('center',x,z,.12,take,yaw);
      }
      if(cycle)for(const side of cycle.sides){
        const off=side===0?0:side*(r.w/2-cycle.width/2-.25),cx=x+rx*off,cz=z+rz*off;
        if(occupied(cx,cz,cycle.width/2))continue;
        add('cycle-bed',cx,cz,cycle.width,take,yaw,{evidence:cycle.evidence});
        if(side!==0)add('cycle-edge',x+rx*(off-side*cycle.width/2),z+rz*(off-side*cycle.width/2),.12,take,yaw);
      }
    }
    if(paint){
      const bend=bends.get(r);
      // A through-road join is not a license to paint across an actual
      // side street. Skip both ends if another ground carriageway meets it.
      if(prior&&(bend?.[2]&1)&&!roadNear(r.a[0],r.a[1]).some(branch=>branch!==r&&branch!==prior.road&&
        !branch.walk&&!branch.bridge&&!branch.tunnel&&
        ((branch.a[0]===r.a[0]&&branch.a[1]===r.a[1])||(branch.b[0]===r.a[0]&&branch.b[1]===r.a[1])))){
        for(let i=0;i<2;i++){
          const offset=(i===0?-1:1)*(r.w/2-edgeInset);
          if(meetEdges(prior.last[i],first[i],bend[0],offset,protectedEnd))paintStats.joins++;
        }
      }
      previous={road:r,last};
    }
    if(cycle&&length>=12){
      const d=length/2,x=r.a[0]+ux*d,z=r.a[1]+uz*d;
      for(const side of cycle.sides){const off=side*(r.w/2-cycle.width/2-.25),cx=x+rx*off,cz=z+rz*off;
        if(!blocked(cx,cz,3)&&!occupied(cx,cz,1))add('bicycle',cx,cz,1.05,2.8,yaw+(side<0?Math.PI:0),{evidence:cycle.evidence});}
    }
    // Concrete pedestrian bollards, NOT flexible cycle-lane delineators. Kept
    // outside carriageways, footpath centrelines and every crossing approach.
    if(!includePosts||r.walk||r.w<8||length<18)continue;
    for(const side of [-1,1])for(let d=6;d<length-6;d+=6){
      const x=r.a[0]+ux*d+rx*side*(r.w/2+.55),z=r.a[1]+uz*d+rz*side*(r.w/2+.55);
      if(blocked(x,z,2)||occupied(x,z,.55)||exclude(x,z,1)||roadNear(x,z).some(o=>segmentDistance(x,z,o.a,o.b)<(o.walk?o.w/2+.55:o.w/2+.25)))continue;
      const key=`${Math.round(x)},${Math.round(z)}`;if(keys.has(key)||posts.some(p=>Math.hypot(p.x-x,p.z-z)<2))continue;
      keys.add(key);posts.push({id:`post:${key}`,x,z,radius:POST_RADIUS,height:POST_HEIGHT,evidence:'authored-pedestrian-edge'});
    }
  }
  return {paintStats:Object.freeze(paintStats),priorityZones:freeze(priorityZones),crossingZones:freeze(crossingZones),decals:freeze(decals),posts:freeze(posts),cycles:freeze(cycles),accuracy:'Authored dimensions on stored roads; not a surveyed city inventory'};
}
/** Stable grid broad phase, bounded to existing occupied cells. */
export function createPostCollider(posts){
  // Numeric buckets avoid building a string for each candidate cell on every
  // fixed step. Preserve the original X/Z and insertion order of resolution.
  const columns=new Map();
  for(const p of posts){
    const x=Math.floor(p.x/8),z=Math.floor(p.z/8);
    let column=columns.get(x);
    if(!column){column=new Map();columns.set(x,column);}
    let bucket=column.get(z);
    if(!bucket){bucket=[];column.set(z,bucket);}
    bucket.push({...p});
  }
  return (body,radius)=>{
    if(!body||!finite(body.x)||!finite(body.z)||!finite(radius)||radius<=0||radius>4)return false;
    let hit=false;
    const x0=Math.floor((body.x-radius-POST_RADIUS)/8),x1=Math.floor((body.x+radius+POST_RADIUS)/8);
    const z0=Math.floor((body.z-radius-POST_RADIUS)/8),z1=Math.floor((body.z+radius+POST_RADIUS)/8);
    for(let x=x0;x<=x1;x++){
      const column=columns.get(x);
      if(!column)continue;
      for(let z=z0;z<=z1;z++){
        const bucket=column.get(z);
        if(!bucket)continue;
        for(const p of bucket){
          const dx=body.x-p.x,dz=body.z-p.z,limit=radius+p.radius;
          if(Math.abs(dx)>limit||Math.abs(dz)>limit)continue;
          const d=Math.hypot(dx,dz);
          if(d>=limit)continue;
          body.x=p.x+(d>1e-8?dx/d:1)*(limit+.001);
          body.z=p.z+(d>1e-8?dz/d:0)*(limit+.001);
          hit=true;
        }
      }
    }
    return hit;
  };
}
