import {bounds, distance, inside, spatialIndex} from '../tirana-city-completion/placementCore.mjs';
export const WALL_CELL=72;
const cached = new WeakMap();
const midpoint=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

export function wallSegmentDistance(a,b,c,d){
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;
  return Math.min(distance(a,c,d),distance(b,c,d),distance(c,a,b),distance(d,a,b));
}
function roadBounds(r){
  const pad=r.w/2+2.5;
  return [Math.min(r.a[0],r.b[0])-pad,Math.min(r.a[1],r.b[1])-pad,
          Math.max(r.a[0],r.b[0])+pad,Math.max(r.a[1],r.b[1])+pad];
}
export function wallWorldMask(world){
  // The simulation and scenery wrap the same clearance arrays. Do not
  // allocate a second set of city-wide spatial indexes for a new wrapper.
  const saved=cached.get(world.buildings);
  if(saved&&saved.roads===world.roads&&saved.water===world.water)return saved.clear;
  const roads=spatialIndex(world.roads.filter(r=>!r.tunnel&&r.w>0),roadBounds);
  const buildings=spatialIndex(world.buildings.filter(b=>b.p?.length>=3),b=>bounds(b.p));
  const water=spatialIndex(world.water.filter(w=>w.line?.length>1),w=>bounds(w.line));
  const waterAreas=spatialIndex(world.water.filter(w=>Array.isArray(w)&&w.length>=3),bounds);
  const prepare=(a,b,depth)=>{
    const p=midpoint(a,b), reach=Math.hypot(a[0]-b[0],a[1]-b[1])/2, pad=depth/2+.16;
    const [x,z]=p;
    let roadSet, buildingSet, areaSet, waterSet;
    const roadRadius=r=>r.w/2+pad+((!r.walk&&!r.cycle&&r.w>=4&&r.tags?.sidewalk!=='no')?1.6:.35);
    const check=(a,b)=>{
      const p=midpoint(a,b);
      const hits=(shape,holes=[])=>[a,p,b].some(q=>inside(...q,shape,holes))||
        [shape,...holes].some(r=>r.some((v,i)=>wallSegmentDistance(a,b,v,r[(i+1)%r.length])<pad));
      if((roadSet??=roads(x,z,reach+pad)).some(r=>wallSegmentDistance(a,b,r.a,r.b)<roadRadius(r)))return false;
      if((buildingSet??=buildings(x,z,reach+pad)).some(b=>hits(b.p,b.holes||[])))return false;
      if((areaSet??=waterAreas(x,z,reach+pad)).some(w=>hits(w)))return false;
      return !(waterSet??=water(x,z,reach+pad+25)).some(w=>w.line.slice(1).some((v,i)=>
        wallSegmentDistance(a,b,w.line[i],v)<(w.width||4)/2+pad));
    };
    // A road segment and its clearance radius form a convex capsule.
    // Two endpoints in the same capsule prove the complete source row is blocked.
    check.fullyBlocked=(a,b)=>(roadSet??=roads(x,z,reach+pad)).some(r=>{
      const r0=roadRadius(r);
      return distance(a,r.a,r.b)<r0&&distance(b,r.a,r.b)<r0;
    });
    return check;
  };
  const clear=(a,b,depth)=>prepare(a,b,depth)(a,b);
  clear.prepare=prepare;
  cached.set(world.buildings,{roads:world.roads,water:world.water,clear});
  return clear;
}
// Recover the safe portions of mapped rows that touch a clearance boundary.
export function splitClearRow(a,b,clear){
  if(clear(a,b))return [[a,b]];
  if(clear.fullyBlocked?.(a,b))return [];
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  const bins=Math.ceil(len/.4);
  const at=t=>[a[0]+dx*t,a[1]+dz*t];
  const output=[];
  let first=-1;
  for(let i=0;i<=bins;i++){
    const safe=i<bins&&clear(at(i/bins),at((i+1)/bins));
    if(safe){if(first<0)first=i;continue;}
    if(first<0)continue;
    const low=first/bins+(first===0?0:.15/len);
    const high=i/bins-(i===bins?0:.15/len);
    first=-1;
    if((high-low)*len<1.2)continue;
    const p=at(low),q=at(high);
    // Test the complete remaining segment, not just the sampled subintervals.
    if(clear(p,q))output.push([p,q]);
  }
  return output;
}
export function buildWallCells(rows,world,excluded,{preclipped=false}={}){
  const clear=wallWorldMask(world),cells=new Map(),seenEdges=new Set();
  for(const [id,edgeIndex,ax,az,bx,bz,height,depth,style,surveyedHeight] of rows){
    const sourceA=[ax,az],sourceB=[bx,bz],sourceLen=Math.hypot(bx-ax,bz-az);
    if(![ax,az,bx,bz,height,depth].every(Number.isFinite)||depth<=0||height<=0||sourceLen<.34||sourceLen>8.02)continue;
    const extDepth=depth+.055; // Include the widest part of the visible coping.
    const check=clear.prepare(sourceA,sourceB,extDepth);
    const pieces=preclipped?(check(sourceA,sourceB)?[[sourceA,sourceB]]:[]):splitClearRow(sourceA,sourceB,check);
    for(const [a,b] of pieces){
      const p=midpoint(a,b),dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      // Retain the closed race-ribbon exclusion after world clipping.
      const tests=Math.max(1,Math.ceil(len/.8));
      if(excluded&&Array.from({length:tests+1},(_,i)=>i/tests).some(t=>
        excluded(a[0]+dx*t,a[1]+dz*t,extDepth/2+.42)))continue;
      const edge=[a.map(v=>v.toFixed(6)).join(','),b.map(v=>v.toFixed(6)).join(',')].sort().join(';');
      if(seenEdges.has(edge))continue;
      seenEdges.add(edge);
      const cx=Math.floor(p[0]/WALL_CELL),cz=Math.floor(p[1]/WALL_CELL),key=cx+':'+cz;
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push({id,edgeIndex,a,b,x:p[0],z:p[1],len,height,depth,style,surveyedHeight});
    }
  }
  return cells;
}
export function wallVisibleKeys(x,z,distance){
  const out=[];
  for(let i=Math.floor((x-distance)/WALL_CELL);i<=Math.floor((x+distance)/WALL_CELL);i++)
    for(let j=Math.floor((z-distance)/WALL_CELL);j<=Math.floor((z+distance)/WALL_CELL);j++){
      const d=Math.hypot(Math.max(i*WALL_CELL-x,0,x-(i+1)*WALL_CELL),
                         Math.max(j*WALL_CELL-z,0,z-(j+1)*WALL_CELL));
      if(d<=distance)out.push({key:i+':'+j,d});
    }
  return out.sort((a,b)=>a.d-b.d).map(v=>v.key);
}
