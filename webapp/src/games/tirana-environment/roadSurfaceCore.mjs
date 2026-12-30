import clipping from 'polygon-clipping';
import {occupiedCorners} from './occupiedCorners.mjs';
import {drives} from '../tirana-city-source/centralRelationData.mjs';

// The archived central lanes have a uniform visual width, including two
// service drives where that template crossed a restored building. Coordinates
// must match both archived endpoints. Keep the source width for navigation.
const wallLimits=new Map();
for(const {points,limits} of drives)limits.forEach((limit,i)=>{
  if(limit!=null)wallLimits.set(points[i][0],{a:points[i],b:points[i+1],limit});
});
function serviceWallLimit(road) {
  if(road.w!==6.2||road.walk||road.bridge||road.tunnel||road.name)return 0;
  const item=wallLimits.get(road.a[0]);
  return item&&item.a[1]===road.a[1]&&item.b[0]===road.b[0]&&item.b[1]===road.b[1]?item.limit:0;
}

const arterialClasses=new Set(['tertiary','secondary','primary','trunk','motorway',
  'tertiary_link','secondary_link','primary_link','trunk_link','motorway_link']);
const archived=r=>!r.highway&&!r.way&&!r.tags&&!r.walk&&!r.bridge&&!r.tunnel;
const specialApron=r=>isShallvaretFrontage(r)||BRRYLI_APRON_IDS.has(r.id)||
  (r.name==='Rruga e Elbasanit'&&r.tags?.sidewalk==='no'&&
    (String(r.way)==='624942332'||String(r.way)==='624942344'));

/** [start tangent, end tangent, optional shared-end bits]. Share both edges
 * of the bisector, including straight joins. Scale by each strip's half width
 * so the road, cutting mask and paving use the same cross-section.
 * The generator lets streamed consumers budget the network scans. */
export function* roadBendSteps(roads, exclusions=occupiedCorners) {
  const caps=new WeakMap(),degree=new Map();
  // Legacy central records lack way IDs. Exclude ambiguous junctions even
  // if the adjoining array records happen to share a name.
  for(let i=0;i<roads.length;i++){
    if(i%1024===0)yield;
    const r=roads[i];
    if(!archived(r))continue;
    for(const p of [r.a,r.b]){
      const key=p.join(':');
      degree.set(key,(degree.get(key)||0)+1);
    }
  }
  for (let i=1; i<roads.length; i++) {
    if(i%1024===0)yield;
    const a=roads[i-1], b=roads[i];
    if (a.way!==b.way || a.w!==b.w || !(a.w>0 && a.w<=15) ||
        a.walk || b.walk || a.tunnel || b.tunnel || a.bridge || b.bridge ||
        a.layer!==b.layer || a.highway!==b.highway ||
        a.b[0]!==b.a[0] || a.b[1]!==b.a[1] || a.nodeB!==b.nodeA) continue;
    const local=a.way&&a.w<=8&&
      (a.highway==='residential'||a.highway==='living_street'||a.highway==='service');
    const sameWay=a.way&&arterialClasses.has(a.highway);
    const centre=archived(a)&&archived(b)&&a.name&&a.name===b.name&&degree.get(a.b.join(':'))===2;
    if(!(local||sameWay||centre))continue;
    const ax=a.b[0]-a.a[0], az=a.b[1]-a.a[1], bx=b.b[0]-b.a[0], bz=b.b[1]-b.a[1];
    const lengthA=Math.hypot(ax,az), lengthB=Math.hypot(bx,bz);
    const dot=ax*bx+az*bz;
    if (dot<=0 || Math.min(lengthA,lengthB)<.5) continue;
    const turn=(ax*bz-az*bx)/(lengthA*lengthB+dot);
    const reach=Math.abs(turn)*(a.w/2+1.9);
    // Keep at least 20% of each inner edge, even between two tight bends.
    // For local streets trim only at a positively identified source node.
    // The outer corner never goes beyond the existing local strip.
    const shared=reach<=Math.min(1.9,lengthA*.4,lengthB*.4)&&(!local||!!a.nodeB)&&
      Number(a.layer??a.tags?.layer??0)===0&&Number(b.layer??b.tags?.layer??0)===0&&
      !specialApron(a)&&!specialApron(b)&&!exclusions.has(a.b.join(':'));
    // Keep the former outside-only treatment on other eligible local bends.
    if(!shared&&!(local&&reach>.06&&reach<=Math.min(1.9,lengthA*.7,lengthB*.7)))continue;
    const start=caps.get(a)??[0,0,0];
    start[1]=turn;
    if(shared)start[2]|=2;
    caps.set(a,start);
    caps.set(b,[turn,0,shared?1:0]);
  }
  return caps;
}

export function roadBendCaps(roads, exclusions) {
  const steps=roadBendSteps(roads, exclusions);
  let step=steps.next();
  while(!step.done)step=steps.next();
  return step.value;
}

// Only static full-city consumers opt in. Keep edited networks, partial
// lists and offline exclusion passes on the uncached roadBendCaps path.
const fixedBends=new WeakMap();
// Cycles stream in small slices. Reuse a completed static table but never
// force the entire synchronous scan on a cache miss or partial network.
export function* streamedRoadBends(roads){
  return fixedBends.get(roads) ?? (yield* roadBendSteps(roads));
}
export function staticRoadBends(roads) {
  if(!fixedBends.has(roads))fixedBends.set(roads,roadBendCaps(roads));
  return fixedBends.get(roads);
}

export function roadRing(road, width = road.w, extension = .06, caps) {
  const [ax, az] = road.a, [bx, bz] = road.b;
  const length = Math.hypot(bx - ax, bz - az);
  if (length < .01 || !Number.isFinite(width) || width <= 0) return null;
  const ux = (bx - ax) / length, uz = (bz - az) / length;
  const nx = -uz * width / 2, nz = ux * width / 2;
  const bend=caps?.get(road);
  const start=bend ? bend[0]*width/2 : 0, end=bend ? bend[1]*width/2 : 0;
  const joinStart=bend?.[2]&1,joinEnd=bend?.[2]&2;
  const al=joinStart?-start:Math.max(extension,-start), ar=joinStart?start:Math.max(extension,start);
  const bl=joinEnd?-end:Math.max(extension,-end), br=joinEnd?end:Math.max(extension,end);
  const ring=[[ax-ux*al+nx,az-uz*al+nz], [bx+ux*bl+nx,bz+uz*bl+nz],
    [bx+ux*br-nx,bz+uz*br-nz], [ax-ux*ar-nx,az-uz*ar-nz]];
  // Restrict only asphalt and its 2 cm mask, never the wider footway donor.
  const limit=(width===road.w||width===road.w+.04)?serviceWallLimit(road):0;
  if(limit){
    const trim=Math.sign(limit)*(road.w/2-Math.abs(limit));
    const start=limit>0?0:2;
    for(let i=start;i<start+2;i++){ring[i][0]+=uz*trim;ring[i][1]-=ux*trim;}
  }
  return ring;
}

// The widest apron adds 2.5 m on one side. Bend caps extend at most
// 1.9 m along the road. Their sum bounds either world axis.
const maskPad=width=>width/2+2.5+1.9;

/** One broad phase for the static city. A plaza and a sidewalk share the
 * exact carriageway shape but disagree about bridges. Grass also yields to
 * footways and aprons. Materialize the two shapes only in queried cells. */
export function roadSurfaceMasks(roads, size = 64, caps = roadBendCaps(roads)) {
  const bins = new Map();
  for (let i=0;i<roads.length;i++) {
    const {a,b,w,tunnel}=roads[i];
    if(tunnel||!Number.isFinite(w))continue;
    const pad=maskPad(w);
    const x0=Math.min(a[0],b[0])-pad,z0=Math.min(a[1],b[1])-pad;
    const x1=Math.max(a[0],b[0])+pad,z1=Math.max(a[1],b[1])+pad;
    for (let x=Math.floor(x0/size);x<=Math.floor(x1/size);x++)
      for (let z=Math.floor(z0/size);z<=Math.floor(z1/size);z++) {
        const key=`${x}:${z}`;
        const bin=bins.get(key);
        if(bin)bin.push(i);else bins.set(key,[i]);
      }
  }
  const asphalt=new Array(roads.length),paving=new Array(roads.length);
  function makeMask(road,includePaving){
    const pavement=includePaving?generatedPavingRing(road,caps):null;
    if(road.walk&&!pavement)return null;
    const ring=pavement||roadRing(road,road.w+.04,.1,caps);
    return ring?{ring:snapRing(ring),bounds:bounds(ring)}:null;
  }
  function cut(polygon,groundOnly,includePaving) {
    if (!polygon?.length) return [];
    const [x0,z0,x1,z1] = bounds(polygon[0]), candidates = [];
    const cache=includePaving?paving:asphalt;
    for(let x=Math.floor(x0/size);x<=Math.floor(x1/size);x++)
      for(let z=Math.floor(z0/size);z<=Math.floor(z1/size);z++){
        const bin=bins.get(`${x}:${z}`);
        if(!bin)continue;
        for(const i of bin){
          const road=roads[i];
          if((groundOnly&&road.bridge)||(!includePaving&&road.walk))continue;
          if(cache[i]===undefined){
            const {a,b,w}=road,pad=maskPad(w);
            if(Math.min(a[0],b[0])-pad>x1||Math.max(a[0],b[0])+pad<x0||
               Math.min(a[1],b[1])-pad>z1||Math.max(a[1],b[1])+pad<z0)continue;
            cache[i]=makeMask(road,includePaving);
          }
          const item=cache[i];
          if(!item)continue;
          const [a,b,c,d]=item.bounds;
          if(a>x1||c<x0||b>z1||d<z0)continue;
          // Padded bounds can reach earlier cells. Emit once at the first
          // shared exact cell to keep the order of convex subtractions.
          if(Math.floor(Math.max(a,x0)/size)===x&&
             Math.floor(Math.max(b,z0)/size)===z)candidates.push(item);
        }
      }
    if(!candidates.length)return [polygon];
    if(polygon.length===1&&isConvex(polygon[0])){
      let parts=[polygon[0]];
      for(const item of candidates){parts=parts.flatMap(part=>subtractConvex(part,item.ring));if(!parts.length)break;}
      return parts.map(ring=>[ring]);
    }
    const snapped=polygon.map(snapRing).filter(r=>r.length>=3);if(!snapped.length)return [];
    const masks=candidates.map(c=>[c.ring]);
    try{return clipping.difference(snapped,...masks);}
    catch{
      // Coincident OSM edges can upset a multi-mask sweep. Sequential clipping
      // at the same millimetre precision retains the conservative road clearance.
      let result=[snapped];
      for(const mask of masks){if(!result.length)break;result=clipping.difference(result,mask);}
      return result;
    }
  }
  return {
    carriageway:polygon=>cut(polygon,false,false),
    plaza:polygon=>cut(polygon,true,false),
    grass:polygon=>cut(polygon,true,true)
  };
}

/** Standalone networks own their own masks, including custom cell sizes. */
export function roadSurfaceIndex(roads, size = 64, {groundOnly=false, includePaving=false} = {}) {
  const masks=roadSurfaceMasks(roads,size);
  return includePaving?masks.grass:groundOnly?masks.plaza:masks.carriageway;
}

export function bounds(ring) {
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const [x,z] of ring){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);}
  return [x0,z0,x1,z1];
}

/** Stable rectangular chunks clip at their boundary; no duplicate cell seams. */
export function splitRoadCells(roads, size = 240, caps = roadBendCaps(roads)) {
  const cells = new Map();
  for(const road of roads){
    if(road.tunnel)continue;
    const ring=isShallvaretFrontage(road)?generatedPavingRing(road):roadRing(road,road.w+(road.walk||road.bridge?0:3.8),.06,caps);if(!ring)continue;
    const [x0,z0,x1,z1]=bounds(ring);
    for(let x=Math.floor(x0/size);x<=Math.floor(x1/size);x++)for(let z=Math.floor(z0/size);z<=Math.floor(z1/size);z++){
      const key=`${x}:${z}`;
      if(!cells.has(key))cells.set(key,{key,x:x*size+size/2,z:z*size+size/2,roads:[],bounds:[x*size,z*size,(x+1)*size,(z+1)*size]});
      cells.get(key).roads.push(road);
    }
  }
  return cells;
}

function snapRing(ring){
 const out=[];for(const p of ring){const q=p.map(n=>Math.round(n*1000)/1000),last=out.at(-1);if(!last||last[0]!==q[0]||last[1]!==q[1])out.push(q);}
 if(out.length>1&&out[0][0]===out.at(-1)[0]&&out[0][1]===out.at(-1)[1])out.pop();return out;
}
/** Convex rectangle clipping used by the cheap distant road mesh. */
export function clipRingToBounds(ring,box){
 let out=ring;
 for(const [axis,limit,sign] of [[0,box[0],1],[0,box[2],-1],[1,box[1],1],[1,box[3],-1]]){
  const input=out;out=[];if(!input.length)break;
  for(let i=0;i<input.length;i++){
   const a=input[i],b=input[(i+1)%input.length],insideA=(a[axis]-limit)*sign>=0,insideB=(b[axis]-limit)*sign>=0;
   if(insideA)out.push(a);
   if(insideA!==insideB){const t=(limit-a[axis])/(b[axis]-a[axis]);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  }
 }
 return out;
}

export function signedArea(ring){return ring.reduce((n,a,i)=>{const b=ring[(i+1)%ring.length];return n+a[0]*b[1]-b[0]*a[1];},0)/2;}
export function isConvex(ring){
 let sign=0;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length],cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(cross)<1e-7)continue;if(sign&&Math.sign(cross)!==sign)return false;sign=Math.sign(cross);}return true;
}
function halfPlane(ring,a,b,sign){
 const out=[],distance=p=>((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))*sign;
 for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length],d=distance(p),e=distance(q);if(d>=0)out.push(p);if((d>=0)!==(e>=0)){const t=d/(d-e);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}}
 return out;
}
export function subtractConvex(subject,mask){
 return subtractEdges(subject,mask,-1);
}
function subtractEdges(subject,mask,skip){
 const outside=[],sign=signedArea(mask)>0?1:-1;let remaining=subject;
 for(let i=0;i<mask.length&&remaining.length>=3;i++){
  if(i===skip)continue;
  const a=mask[i],b=mask[(i+1)%mask.length];
  // A closed input ring repeats its first vertex. A zero-length half-plane
  // would otherwise emit the remaining intersection as an outside piece.
  if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<1e-9)continue;
  const part=halfPlane(remaining,a,b,-sign);
  if(part.length>=3&&Math.abs(signedArea(part))>1e-8)outside.push(part);
  remaining=halfPlane(remaining,a,b,sign);
 }
 return outside;
}

// The explicitly absent left side of this non-elevated approach cannot own a
// synthetic visual apron; only the separately mapped right side is retained. Do not
// generalize to other ways, or use this predicate to remove explicit paths.
const BRRYLI_APRON_IDS=new Set(['23822028:0','23822028:1']);
function isShallvaretFrontage(road){
 return !road.bridge&&!road.walk&&!road.tunnel&&road.a&&road.b&&
  (road.name==='Rruga Dëshmorët e 4 Shkurtit'||road.name==='Rruga Ibrahim Rugova')&&
  [road.a,road.b].every(([x,z])=>x>=-158.66&&x<=-111.67&&z>=211.69&&z<=433.92);
}
export function generatedPavingRing(road,caps){
 if(road.bridge)return null;
 // Tirana Municipality documents a 2.5 m sidewalk, without widening the
 // carriageway, between Myslym Shyri and the Lana bridge at Shallvaret:
 // https://tirana.al/artikull/zgjerohet-me-4-here-trotuari-ne-rrugen-ibrahim-rugova-prane-shallvareve
 // June 2026 Street View Cw_X4AnYt3EjyumEFlwrTA confirms the apartment side.
 // OSM splits this span at z=426.75 and names its northern part Dëshmorët
 // e 4 Shkurtit. Preserve the east shoulder and all road/collision geometry.
 if(isShallvaretFrontage(road)){
  const dx=road.b[0]-road.a[0],dz=road.b[1]-road.a[1],length=Math.hypot(dx,dz);
  if(length>=.01&&Math.abs(dz)>Math.abs(dx)&&Number.isFinite(road.w)&&road.w>0){
   const sign=Math.sign(dz),ox=-dz/length*sign*.3,oz=dx/length*sign*.3;
   return roadRing({...road,a:[road.a[0]+ox,road.a[1]+oz],b:[road.b[0]+ox,road.b[1]+oz]},road.w+4.4);
  }
 }
 // Exact Elbasanit ways with the retained ODbL sidewalk=no tag (Sauk).
 // Keep separate mapped footways and every existing carriageway unchanged.
 if(!road.walk&&road.name==='Rruga e Elbasanit'&&road.tags?.sidewalk==='no'&&
    (String(road.way)==='624942332'||String(road.way)==='624942344'))return null;
 if(!road.walk&&String(road.way)==='23822028'&&BRRYLI_APRON_IDS.has(String(road.id))&&
    road.tags?.['sidewalk:left']==='no'&&road.tags?.['sidewalk:right']==='separate'){
  const dx=road.b[0]-road.a[0],dz=road.b[1]-road.a[1],length=Math.hypot(dx,dz);
  if(length<.01||!Number.isFinite(road.w)||road.w<=0)return roadRing(road,road.w+3.8);
  // Retain the full right-side apron: it may visually connect the separate
  // footway. Center the narrower donor ring halfway into that right half.
  const half=(road.w+3.8)/2,ox=-dz/length*half/2,oz=dx/length*half/2;
  return roadRing({...road,a:[road.a[0]+ox,road.a[1]+oz],b:[road.b[0]+ox,road.b[1]+oz]},half);
 }
 return roadRing(road,road.w+(road.walk?0:3.8),.06,caps);
}

// Resolve only explicit OSM junctions inside a single render district.
// Approaches retain their pavement, paint, graph and collision dimensions.
// Untagged centre roads and grade-separated crossings have no shared owner.
const surfaceRoad = r=>r.way!=null&&r.nodeA!=null&&r.nodeB!=null&&
  r.w>0&&Number.isFinite(r.w)&&!r.walk&&!r.cycle&&!r.bridge&&!r.tunnel&&
  Number(r.layer??r.tags?.layer??0)===0&&!['bridge','tunnel','covered','ford']
    .some(k=>r.tags?.[k]&&r.tags[k]!=='no');

function arm(r,id){
  const [a,b]=r.nodeA===id?[r.a,r.b]:[r.b,r.a];
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  return {r,a,x:dx/len,z:dz/len,len};
}
const dot=(a,b)=>a.x*b.x+a.z*b.z;

// At equal width the geometry alone does not decide the owner. Require
// exactly one continuous, source-tagged way with an already verified
// shared bend cap on each side of the node. Never resolve a four-way tie.
function throughAtT(arms,id,bends){
  if(arms.length!==3||arms.some(({r})=>!r.highway))return;
  const [a,b,c]=arms;
  const [u,v,w]=a.r.way===b.r.way?[a,b,c]:a.r.way===c.r.way?[a,c,b]:[b,c,a];
  if(u.r.way!==v.r.way||w.r.way===u.r.way||u.r.highway!==v.r.highway)return;
  const [left,right]=u.r.nodeB===id?[u,v]:[v,u];
  if(left.r.nodeB!==id||right.r.nodeA!==id||
     !(bends.get(left.r)?.[2]&2)||!(bends.get(right.r)?.[2]&1))return;
  return [left,right,w];
}

/** A branch can meet a through street at both ends.
 * Width takes precedence. Within a width, a host cannot itself be cut
 * by another equal-width host. This keeps ownership acyclic even on
 * short links whose two junctions overlap.
 * Never claim across a district seam or a non-planar terrain transition. */
export function* junctionCutSteps(roads,bends,onPlane){
  const nodes=new Map(),cuts=new Map(),equalHosts=new Set(),ties=[];
  const claim=(road,rings)=>{
    const masks=cuts.get(road);
    if(masks)masks.push(...rings);
    else cuts.set(road,[...rings]);
  };
  for(let i=0;i<roads.length;i++){
    if(i%512===511)yield;
    const r=roads[i];
    if(!surfaceRoad(r))continue;
    for(const id of [r.nodeA,r.nodeB]){
      const list=nodes.get(id);
      if(list)list.push(r);else nodes.set(id,[r]);
    }
  }
  let budget=0;
  for(const [id,list] of nodes){
    if(++budget===512){budget=0;yield;}
    if(list.length<3||list.length>4)continue;
    let arms=list.map(r=>arm(r,id)).sort((a,b)=>b.r.w-a.r.w);
    if(arms[0].r.w!==arms[1].r.w)continue;
    const tied=arms[1].r.w===arms[2].r.w;
    if(tied){
      arms=throughAtT(arms,id,bends);
      if(!arms)continue;
    }
    const [left,right]=arms;
    if(dot(left,right)>-.94||
       arms.some(({a,len})=>!(len>.1)||a[0]!==left.a[0]||a[1]!==left.a[1]))continue;
    if(left.r.way!==right.r.way&&!(left.r.name&&left.r.name===right.r.name&&left.r.highway===right.r.highway))continue;
    const rings=[left,right].map(({r})=>roadRing(r,r.w,.06,bends));
    if(!rings.every(ring=>ring&&isConvex(ring)&&ring.every(onPlane)))continue;
    for(const branch of arms.slice(2)){
      if(branch.r.way===left.r.way||branch.r.way===right.r.way||
         Math.max(Math.abs(dot(left,branch)),Math.abs(dot(right,branch)))>.72)continue;
      if(tied){
        equalHosts.add(left.r);
        equalHosts.add(right.r);
        ties.push([branch.r,rings]);
      }else claim(branch.r,rings);
    }
  }
  for(const [r,rings] of ties){
    if(++budget===512){budget=0;yield;}
    if(!equalHosts.has(r))claim(r,rings);
  }
  return cuts;
}

// If the host strips share the actual bend cap, split across the cap
// first. Extending both near-parallel kerb lines across the other arm
// during sequential subtraction otherwise leaves subpixel slivers.
const samePoint=(p,q)=>Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1])<1e-9;
// Building rings can also meet end-to-end but may have the opposite
// winding. Only the clockwise pair supports splitSubtract's two half-planes.
const connected=(a,b)=>a.length===4&&b.length===4&&samePoint(a[1],b[0])&&samePoint(a[2],b[3])&&
  signedArea(a)<0&&signedArea(b)<0;
function splitSubtract(p,a,b){
  // roadRing is clockwise, with the incoming end at 1→2 and the outgoing
  // start at 3→0. Do not intersect with that same line a second time.
  const left=halfPlane(p,a[1],a[2],-1),right=halfPlane(p,a[1],a[2],1);
  return [...subtractEdges(left,a,1),...subtractEdges(right,b,3)];
}

// A clip line may split one face all the way to its neighbour even when
// the neighbour loses no area. Float32 rounding then puts the new point
// slightly off the neighbour's long edge, opening a crack or a doubled top.
// Reuse that point in the facing triangle before upload. Only inspect new
// cut vertices and this strip's indices, never other surfaces in the batch.
function shareCutVertices(positions,indices,first,cuts){
  for(const p of cuts){
    const x=positions[3*p],z=positions[3*p+2];
    for(let i=first,end=indices.length;i<end;i+=3){
      if(indices[i]===p||indices[i+1]===p||indices[i+2]===p)continue;
      for(let j=0;j<3;j++){
        const a=indices[i+j],b=indices[i+(j+1)%3],c=indices[i+(j+2)%3];
        const ax=positions[3*a]-x,az=positions[3*a+2]-z;
        const bx=positions[3*b]-x,bz=positions[3*b+2]-z;
        if(ax*bx+az*bz>=0||Math.abs(ax*bz-az*bx)>1e-9)continue;
        indices[i+(j+1)%3]=p;
        indices.push(p,b,c);
        break;
      }
    }
  }
}

/**
 * Keep the strip's original tessellation for terrain sampling. Only a triangle
 * crossing the mouth of the branch needs new positions. Adjacent fragments
 * share vertices to nanometre precision within this strip, never across materials.
 */
export function cutJunctionStrip(batch,first,masks,y,style,projection){
  const {positions,indices,styles}=batch;
  const strip=indices.splice(first);
  if(!strip.length)return;
  const start=Math.min(...strip);
  const source=positions.splice(start*3);
  styles.length=start*2;
  const byPosition=new Map(),cuts=[];
  const vertex=i=>[source[(i-start)*3],source[(i-start)*3+2]];
  const insert=(point,triangle)=>{
    const [x,z]=point;
    const key=Math.round(x*1e9)+':'+Math.round(z*1e9);
    let i=byPosition.get(key);
    if(i===undefined){
      i=positions.length/3;
      const u=projection?Math.max(-1,Math.min(1,x*projection.x+z*projection.z+projection.bias)):0;
      positions.push(x,y,z);
      styles.push(style,Math.round(127+127*u));
      byPosition.set(key,i);
      if(!triangle.includes(point))cuts.push(i);
    }
    return i;
  };
  const clips=[];
  for(let i=0;i<masks.length;i+=2){
    let a=masks[i],b=masks[i+1];
    if(b&&connected(b,a))[a,b]=[b,a];
    if(b&&connected(a,b))clips.push({a,b,box:bounds([...a,...b])});
    else{
      clips.push({a,box:bounds(a)});
      if(b)clips.push({a:b,box:bounds(b)});
    }
  }
  for(let i=0;i<strip.length;i+=3){
    const triangle=[vertex(strip[i]),vertex(strip[i+1]),vertex(strip[i+2])];
    const [x,z,X,Z]=bounds(triangle);
    let parts=[triangle];
    for(const {a,b,box:[x0,z0,x1,z1]} of clips){
      if(x>=x1||X<=x0||z>=z1||Z<=z0)continue;
      parts=parts.flatMap(part=>b?splitSubtract(part,a,b):subtractConvex(part,a));
      if(!parts.length)break;
    }
    // An infinite separating line can split a triangle outside the actual
    // mask. Keep the original triangle when no area was removed.
    const area=parts.reduce((sum,p)=>sum+Math.abs(signedArea(p)),0);
    if(Math.abs(signedArea(triangle))-area<1e-8)parts=[triangle];
    for(const part of parts){
      const a=insert(part[0],triangle);
      let b=insert(part[1],triangle);
      for(let j=2;j<part.length;j++){
        const c=insert(part[j],triangle);
        if(a!==b&&a!==c&&b!==c)indices.push(a,b,c);
        b=c;
      }
    }
  }
  shareCutVertices(positions,indices,first,cuts);
}
