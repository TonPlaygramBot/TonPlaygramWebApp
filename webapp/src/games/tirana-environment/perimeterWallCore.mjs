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
  if(cached.has(world))return cached.get(world);
  const roads=spatialIndex(world.roads.filter(r=>!r.tunnel&&r.w>0),roadBounds);
  const buildings=spatialIndex(world.buildings.filter(b=>b.p?.length>=3),b=>bounds(b.p));
  const water=spatialIndex(world.water.filter(w=>w.line?.length>1),w=>bounds(w.line));
  const waterAreas=spatialIndex(world.water.filter(w=>Array.isArray(w)&&w.length>=3),bounds);
  const clear=(a,b,depth)=>{
    const p=midpoint(a,b), reach=Math.hypot(a[0]-b[0],a[1]-b[1])/2, pad=depth/2+.16;
    const hits=(shape,holes=[])=>[a,p,b].some(q=>inside(...q,shape,holes))||
      [shape,...holes].some(r=>r.some((v,i)=>wallSegmentDistance(a,b,v,r[(i+1)%r.length])<pad));
    if(roads(...p,reach+pad).some(r=>{
      const hasWalk=(!r.walk&&!r.cycle&&r.w>=4&&r.tags?.sidewalk!=='no');
      return wallSegmentDistance(a,b,r.a,r.b)<r.w/2+pad+(hasWalk?1.6:.35);
    }))return false;
    if(buildings(...p,reach+pad).some(b=>hits(b.p,b.holes||[])))return false;
    if(waterAreas(...p,reach+pad).some(w=>hits(w)))return false;
    return !water(...p,reach+pad+25).some(w=>w.line.slice(1).some((v,i)=>
      wallSegmentDistance(a,b,w.line[i],v)<(w.width||4)/2+pad));
  };
  cached.set(world,clear);return clear;
}
export function buildWallCells(rows,world,excluded){
  const clear=wallWorldMask(world),cells=new Map(),seenEdges=new Set();
  for(const [id,,ax,az,bx,bz,height,depth,style] of rows){
    const a=[ax,az],b=[bx,bz],p=midpoint(a,b),len=Math.hypot(bx-ax,bz-az);
    if(![ax,az,bx,bz,height,depth].every(Number.isFinite)||len<.34||len>8.02||
       !clear(a,b,depth))continue;
    // A continuous wall must not straddle any racing ribbon or its closing edge.
    const tests=Math.max(1,Math.ceil(len/.8));
    if(excluded&&Array.from({length:tests+1},(_,i)=>i/tests).some(t=>
      excluded(ax+(bx-ax)*t,az+(bz-az)*t,depth/2+.42)))continue;
    const edge=[a.join(','),b.join(',')].sort().join(';');
    if(seenEdges.has(edge))continue;
    seenEdges.add(edge);
    const cx=Math.floor(p[0]/WALL_CELL),cz=Math.floor(p[1]/WALL_CELL),key=cx+':'+cz;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push({id,a,b,x:p[0],z:p[1],len,height,depth,style});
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
