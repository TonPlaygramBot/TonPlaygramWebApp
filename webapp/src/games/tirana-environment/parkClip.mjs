import clipping from 'polygon-clipping';
import {roadCorridor} from './surfaceCore.mjs';
import {trackSurfaceTriangles} from '../kartroyale/tyreBarrierCore.mjs';

function closed(ring) {
  const first=ring[0],last=ring.at(-1);
  return first && (first[0]!==last[0] || first[1]!==last[1])?[...ring,first]:ring;
}

function bounds(ring) {
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for (const [x,z] of ring) {
    minX=Math.min(minX,x); maxX=Math.max(maxX,x);
    minZ=Math.min(minZ,z); maxZ=Math.max(maxZ,z);
  }
  return [minX,minZ,maxX,maxZ];
}

function snapRing(ring) {
  const out=[];
  for(const point of ring) {
    const [x,y]=point.map(n=>Math.round(n*1000)/1000),prev=out.at(-1);
    if (!prev || x!==prev[0] || y!==prev[1])out.push([x,y]);
  }
  if(out.length>1&&out[0][0]===out.at(-1)[0]&&out[0][1]===out.at(-1)[1])out.pop();
  return new Set(out.map(p=>p.join(','))).size>=3?closed(out):null;
}

// Index the small park set. Assign masks in source order so coincident
// edges enter the sweep in the same order as a full catalogue scan.
function parkMasks(parkRings,cutRings,roads,failures) {
  const parks=[],bins=new Map(),cell=128;
  let west=Infinity,north=Infinity,east=-Infinity,south=-Infinity;
  for(const [index,ring] of parkRings.entries()){
    if(ring.length<3)continue;
    const [x,z,xx,zz]=bounds(ring);
    if(!Number.isFinite(x+z+xx+zz)){
      failures.push({index,message:'Invalid park bounds'});
      continue;
    }
    const park={index,ring,x,z,xx,zz,nearby:[],last:0};
    parks.push(park);
    west=Math.min(west,x);north=Math.min(north,z);
    east=Math.max(east,xx);south=Math.max(south,zz);
    for(let i=Math.floor(x/cell);i<=Math.floor(xx/cell);i++)
      for(let j=Math.floor(z/cell);j<=Math.floor(zz/cell);j++){
        const key=i*65536+j,bin=bins.get(key);
        if(bin)bin.push(park);else bins.set(key,[park]);
      }
  }
  if(!parks.length)return parks;
  let stamp=0;
  function add(ring) {
    if(!ring||ring.length<3)return;
    const [x,z,xx,zz]=bounds(ring);
    if(x>east||z>south||xx<west||zz<north)return;
    stamp++;
    let mask;
    for(let i=Math.floor(Math.max(west,x)/cell);i<=Math.floor(Math.min(east,xx)/cell);i++)
      for(let j=Math.floor(Math.max(north,z)/cell);j<=Math.floor(Math.min(south,zz)/cell);j++){
        const bin=bins.get(i*65536+j);
        if(!bin)continue;
        for(const park of bin){
          if(park.last===stamp)continue;
          park.last=stamp;
          if(x<=park.xx&&z<=park.zz&&xx>=park.x&&zz>=park.z)park.nearby.push(mask??=closed(ring));
        }
      }
  }
  for(const ring of cutRings)add(ring);
  // A road's padded endpoints conservatively bound its rotated corridor.
  // Only construct the five-point mask where a park could actually need it.
  for(const road of roads){
    // Buried roads do not occupy the visible park surface. Match the
    // at-grade road mask and leave bridges/other clearance rules intact.
    if(road.tunnel)continue;
    const {a,b,w}=road,pad=road.walk?.2:2.5,reach=w/2+pad;
    if(!a||!b||Math.max(a[0],b[0])+reach<west||Math.min(a[0],b[0])-reach>east||
       Math.max(a[1],b[1])+reach<north||Math.min(a[1],b[1])-reach>south)continue;
    add(roadCorridor(road,pad));
  }
  return parks;
}

// The same course exclusion applies to ordinary parks and the square's
// planting islands. Support both coordinate pairs and variable-width points.
export function parkTrackCuts(track) {
  if(!track)return [];
  const point=p=>Array.isArray(p)?p:[p.x,p.z];
  const {points,width}=track;
  const cuts=points.map((a,i)=>{
    const b=points[(i+1)%points.length];
    return roadCorridor({a:point(a),b:point(b),w:Math.max(a.width||width,b.width||width)},1);
  }).filter(Boolean);
  // The padded rectangles end at the centreline vertices. Keep the actual
  // joined road triangles clear at the outside of bends as well.
  if(points.length>=3){
    const path=points.map(p=>Array.isArray(p)?{x:p[0],z:p[1]}:p);
    cuts.push(...trackSurfaceTriangles({points:path,width}));
  }
  return cuts;
}

export function clipParkSurfaces(parkRings, cutRings, roads=[]) {
  const polygons=[],failures=[];
  let retries=0;
  for(const {index,ring,nearby} of parkMasks(parkRings,cutRings,roads,failures)){
    const park=closed(ring);
    if(!nearby.length){polygons.push([park]);continue;}
    try {
      polygons.push(...clipping.difference([park],...nearby.map(p=>[p])));
    } catch {
      // Retry only the problematic polygon on a millimetre grid. Keep every
      // successful park; never fall back to an uncut surface across a road.
      retries++;
      try {
        const fixed=snapRing(park);
        if(!fixed)throw Error('Degenerate source polygon');
        polygons.push(...clipping.difference([fixed],...nearby.map(snapRing).filter(Boolean).map(p=>[p])));
      } catch(e) {
        failures.push({index,message:String(e)});
      }
    }
  }
  return {polygons, failures, retries};
}

/** One visible owner for overlapping, already-clipped ordinary park surfaces.
 * Only a successfully triangulated render surface can own area. A missing
 * mask, exceeded budget or failed triangulation retains the original donor
 * rather than introducing a hole. Do not use this to change grass/trees or
 * world/collision polygons. */
export function ownParkSurfaceGeometry(polygons,make,complete,dispose){
 const bins=new Map(),parts=[],failures=[];
 const cell=128,MAX_BINS=256,MAX_OWNERS=48,MAX_PIECES=128,MAX_VISITS=512;
 const keys=box=>{
  const [x,z,X,Z]=box.map(v=>Math.floor(v/cell));
  const count=(X-x+1)*(Z-z+1);
  if(!Number.isFinite(count)||count<=0||count>MAX_BINS)return null;
  const result=[];
  for(let i=x;i<=X;i++)for(let j=z;j<=Z;j++)result.push(i+':'+j);
  return result;
 };
 let serial=0;
 function register(polygon){
  const box=bounds(polygon[0]),cells=keys(box);
  if(!cells)return;
  const owner={polygon,box,order:serial++};
  for(const key of cells){let bin=bins.get(key);if(!bin)bins.set(key,bin=[]);bin.push(owner);}
 }
 function original(polygon,index,reason){
  if(reason)failures.push({index,message:reason});
  const geometry=make(polygon);parts.push(geometry);
  // An incomplete original donor must never cut any later surface.
  if(complete(polygon,geometry))register(polygon);
 }
 for(const [index,polygon] of polygons.entries()){
  if(!polygon?.[0]?.length){original(polygon,index,'Invalid park ownership input');continue;}
  const box=bounds(polygon[0]),cells=keys(box);
  if(!cells){original(polygon,index,'Park ownership bin budget');continue;}
  const near=new Set();let visits=0;
  candidates:for(const key of cells)for(const owner of bins.get(key)??[]){
   if(++visits>MAX_VISITS)break candidates;
   const [x,z,X,Z]=owner.box;
   if(box[0]>=X||box[2]<=x||box[1]>=Z||box[3]<=z)continue;
   near.add(owner);if(near.size>MAX_OWNERS)break candidates;
  }
  if(near.size>MAX_OWNERS||visits>MAX_VISITS){original(polygon,index,'Park ownership mask budget');continue;}
  if(!near.size){original(polygon,index);continue;}
  const temp=[];
  try{
   const masks=[...near].sort((a,b)=>a.order-b.order).map(o=>o.polygon);
   const pieces=clipping.difference(polygon,...masks);
   if(pieces.length>MAX_PIECES)throw Error('Park ownership fragment budget');
   for(const piece of pieces){
    const geo=make(piece);temp.push({piece,geo});
    if(!complete(piece,geo))throw Error('Incomplete park ownership geometry');
   }
  }catch(error){
   for(const {geo} of temp)dispose(geo);
   original(polygon,index,String(error));continue;
  }
  for(const {piece,geo} of temp){parts.push(geo);register(piece);}
 }
 return {parts,failures};
}
