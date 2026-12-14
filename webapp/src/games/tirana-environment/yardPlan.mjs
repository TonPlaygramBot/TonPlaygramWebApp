// Offline visual interpretation of compact low-rise homes. No parcel
// boundaries or access records are inferred for use outside the game.
import {bounds, hash, inside, nearestPoint, spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import {wallSegmentDistance} from './perimeterWallCore.mjs';

const homes = new Set(['house','villa','detached','residential']);
const residential = new Set(['residential','living_street']);
const local = new Set([...residential,'service','unclassified','tertiary']);
const excluded = ['amenity','office','tourism','craft','leisure','industrial','shop','construction',
  'military','government','historic','brand','religion','man_made','building:part','healthcare','name',
  'wikidata','wikipedia','wikimedia_commons'];
const centimetre = v => Math.round(v*100)/100 || 0;
const dot = (a,b) => a[0]*b[0]+a[1]*b[1];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1]];
const middle = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2];
const length = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const left = u => [-u[1],u[0]];
const lines = p => p.map((a,i)=>[a,p[(i+1)%p.length]]);

// Fit the minimum-area rectangle in the shell's local axes, so a small
// roof projection or an extra collinear vertex cannot rotate the lot.
export function envelope(p) {
  let best;
  for (const [a,b] of lines(p)) {
    const len = length(a,b);
    if (len < 1) continue;
    const u = sub(b,a).map(t=>t/len), v = left(u);
    const [x,z,r,t] = bounds(p.map(q=>[dot(u,q),dot(v,q)]));
    const area = (r-x)*(t-z);
    if (best && best.area <= area) continue;
    const center = u.map((d,i)=>(d*(x+r)+v[i]*(z+t))/2);
    best = {u,v,center,area,w:r-x,h:t-z};
  }
  return best;
}

export function yardCandidate(b,excludedIds) {
  const tags = b.tags || {};
  const generic = tags.building === 'yes';
  if ((!generic && !homes.has(tags.building)) || b.name || b.special || b.part ||
      b.holes?.length || b.polygons?.length > 1 || b.minHeight > .1 ||
      !(b.h >= 2.8 && b.h <= 10.2) || b.levels > 3 || !b.p || b.p.length < 3 ||
      excluded.some(k=>tags[k]) || excludedIds.has(String(b.id))) return;
  const box = envelope(b.p);
  if (!box) return;
  const {w,h,area} = box;
  const footprint = Math.abs(lines(b.p).reduce((t,[a,b])=>t+a[0]*b[1]-a[1]*b[0],0)/2);
  if (Math.min(w,h)<5.5 || Math.max(w,h)>22 || Math.max(w/h,h/w)>2.6 ||
      footprint<(generic?48:34) || footprint>(generic?285:380) || footprint/area<.65) return;
  return {...box,generic,seed:hash(b.id),building:b};
}

// Gate width is a centred opening on edge zero. Corners are ordered
// so every edge's left normal (-dz,dx) points towards the house.
function shape(face,partial,front,side,back) {
  const {u,v,center,w,h} = face;
  const point = (x,z) => center.map((c,i)=>centimetre(c+x*u[i]+z*v[i]));
  // On a compact lot reserve a strip inward of the frontage, including
  // leaf and post depth. Only its street edge becomes a visible wall.
  const half = w/2+(partial ? -.1 : side);
  const start = -h/2-front, end = partial ? start+1.12 : h/2+back;
  return [point(-half,start),point(half,start),point(half,end),point(-half,end)];
}

function frontage(home,roads) {
  const {center,u,v,w,h,generic} = home;
  let best;
  for (const [j,axis] of [u,v,left(v),left(left(v))].entries()) {
    const inward = left(axis), depth = j%2?w:h;
    const mid = center.map((c,i)=>c-depth/2*inward[i]);
    for (const road of roads) {
      if (road.walk || road.cycle || road.bridge || road.tunnel ||
        (generic ? !residential.has(road.highway) : !local.has(road.highway))) continue;
      const dest = nearestPoint(mid,road.a,road.b);
      const gap = length(mid,dest), distance = gap-road.w/2;
      if (distance < 3.55 || distance > 28) continue;
      const alignment = dot(inward,sub(mid,dest))/gap;
      if (alignment < .81) continue;
      const cost = distance+9*(1-alignment);
      if (!best || cost<best.cost) best = {center,u:axis,v:inward,w:j%2?h:w,h:depth,road,cost};
    }
  }
  return best;
}

const expanded = (p,margin) => {
  const [x,z,r,t] = bounds(p);
  return [x-margin,z-margin,r+margin,t+margin];
};
const outside = (a,b) => a[0]>b[2] || a[1]>b[3] || a[2]<b[0] || a[3]<b[1];
const overlaps = (a,b,shape,pad) => shape.some((v,i)=>
  wallSegmentDistance(a,b,v,shape[(i+1)%shape.length])<pad) || inside(...a,shape);

// Include the whole interior. A wall-only test can otherwise strand a
// short footpath, a small shed, or an established fence inside a new yard.
function fits(p,access,blocks) {
  const box = bounds(p), path = expanded(access,1);
  const edges = lines(p);
  for (const block of blocks) {
    const {a,b,ring,pad,extent,road,entrance} = block;
    if (!outside(box,extent)) {
      if (ring) {
        if (inside(...ring[0],p) || edges.some(([q,r])=>overlaps(q,r,ring,pad))) return false;
      } else if (inside(...a,p) || edges.some(([q,r])=>wallSegmentDistance(q,r,a,b)<pad)) return false;
    }
    if (!road && !entrance && !outside(path,extent)) {
      if (ring ? overlaps(...access,ring,pad+.8) :
        wallSegmentDistance(...access,a,b)<pad+.8) return false;
    }
  }
  return true;
}

// Shorten the actual route to the street at the first pavement (including
// any earlier crossing), never by a guessed distance to its end. The full
// path already cleared buildings, walls, water and tracks in fits(). Leave
// 25 cm plus half a 1.05 m apron, with a centimetre for vector rounding.
function approach([gate,dest],inward,blocks) {
  const delta=sub(dest,gate), len=length(gate,dest);
  if (len<.4 || dot(inward,delta)>-.80*len) return [0,0];
  const at = t=>gate.map((c,i)=>c+t*delta[i]);
  let end=1;
  for (const {road,apron} of blocks) {
    if (!road && !apron) continue;
    const a=road ? road.a : apron[0], b=road ? road.b : apron[1];
    const pad=road ? road.w/2+(road.walk?0:1.9)+.25+.525+.01 : 1.12;
    if (wallSegmentDistance(gate,at(end),a,b)>=pad) continue;
    let low=0,high=end;
    for (let i=0;i<14;i++) {
      const m=(low+high)/2;
      if (wallSegmentDistance(gate,at(m),a,b)>=pad) low=m;
      else high=m;
    }
    end=low;
    if (end*len<.4) return [0,0];
  }
  return delta.map(d=>centimetre(d*end));
}

const barrier = ({a,b,pad,...rest}) => ({a,b,pad,...rest,extent:expanded([a,b],pad)});
const area = (ring,pad,building) => ({ring,pad,building,extent:expanded(ring,pad)});
const index = list => spatialIndex(list,b=>b.extent,32);

// Try progressively tighter setbacks while preserving a ≥1.5 m clear
// strip inside the entrance, including 0.85 m for the folded gate leaves.
const setbacks = [[3.8,2.25,3.1],[2.9,1.65,2.35],[2.2,1.32,1.7],[1.55,1.16,1.22]];
export function planResidentialYards(world,{segments=[],areas=[],excludedIds=new Set(),clear=()=>true}={}) {
  const roadBlocks = world.roads.filter(r=>r.w>0&&!r.tunnel).map(road=>barrier({
    a:road.a,b:road.b,pad:road.w/2+(road.walk ? .9 : 2.32),road
  }));
  const nearRoad = index(roadBlocks);
  const nearBlock = index([...segments.map(barrier),...areas.map(p=>area(p,.6)),
    ...world.buildings.filter(b=>b.p?.length>=3).map(b=>area(b.p,1.02,b))]);
  const candidates = world.buildings.map(b=>yardCandidate(b,excludedIds)).filter(Boolean)
    .sort((a,b)=>Number(a.generic)-Number(b.generic)||a.seed-b.seed);
  const plots = [], occupied = new Map(), used = new Set(), hashes = new Map();
  // The runtime can resolve a house from its hash. Omit ambiguous hashes.
  for (const b of world.buildings) {
    const key=hash(b.id);
    hashes.set(key,(hashes.get(key)||0)+1);
  }
  let frontages=0;
  // Reserve the complete yards first. Narrow frontages may never reduce
  // full coverage or block an already chosen path from a gate to a road.
  for (const partial of [false,true]) for (const home of candidates) {
    if (used.has(home.seed) || hashes.get(home.seed)!==1) continue;
    const [x,z] = home.center;
    const roads = nearRoad(x,z,44);
    const face = frontage(home,roads.map(r=>r.road));
    if (!face) continue;
    if (!partial) frontages++;
    if (partial && face.w < 7.4) continue;
    const blocks = nearBlock(x,z,44).filter(b=>b.building!==home.building);
    blocks.push(...roads);
    const gx = Math.floor(x/48), gz = Math.floor(z/48);
    // Every plot and its street approach are within 44 m of the centre.
    for (let i=gx-2;i<=gx+2;i++) for (let j=gz-2;j<=gz+2;j++) {
      const prior = occupied.get(i+':'+j);
      if (prior) blocks.push(...prior);
    }
    for (const profile of setbacks) {
      if (partial && profile[0] < 2.2) continue;
      const p = shape(face,partial,...profile);
      const gate = middle(p[0],p[1]), dest = nearestPoint(gate,face.road.a,face.road.b);
      const access = [gate,dest];
      if (dot(face.v,sub(gate,dest)) < .73*length(gate,dest) ||
          !fits(p,access,blocks) || !clear(p)) continue;
      const seed = home.seed;
      const height = (105+(seed>>>5)%58)/100, style = (seed>>>2)%4;
      const gateWidth = (310+(seed>>>7)%51)/100;
      const path=approach(access,face.v,blocks);
      const apron=path[0] || path[1] ? [gate,gate.map((c,i)=>c+path[i])] : null;
      plots.push({p,partial,access,path,height,style,gateWidth,seed,generic:home.generic,street:face.road.name});
      used.add(seed);
      const key = gx+':'+gz;
      if (!occupied.has(key)) occupied.set(key,[]);
      occupied.get(key).push(area(p,.9),barrier({a:gate,b:dest,pad:1.12,entrance:true,apron}));
      break;
    }
  }
  return {plots,candidates:candidates.length,frontages};
}
