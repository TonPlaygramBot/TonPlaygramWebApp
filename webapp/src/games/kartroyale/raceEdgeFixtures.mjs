import {trackSurface} from './tyreBarrierCore.mjs';

// The kerbs use the outside rings of the whole race ribbon. Follow those
// same rings through junctions, including holes and folded inside corners.
const CELL=2;
const key=(x,z)=>x*65536+z;
export function raceEdgeFixtures(track){
  const runs=[],grid=new Map(),out=[];
  let perimeter=0;
  for(const polygon of trackSurface(track).polygons)for(const ring of polygon){
    const spans=[];
    let length=0;
    for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(len<.002)continue;
      const edge={x:a[0],z:a[1],dx:dx/len,dz:dz/len,len,start:length};
      spans.push(edge);
      length+=len;
      // Insert in the cells touched by each short piece plus the largest
      // exclusion radius. A long diagonal should not fill its bounding box.
      const steps=Math.ceil(len/CELL);
      for(let j=0;j<steps;j++){
        const x=a[0]+dx*(j+.5)/steps,z=a[1]+dz*(j+.5)/steps;
        const ix=Math.floor(x/CELL),iz=Math.floor(z/CELL);
        for(let u=ix-1;u<=ix+1;u++)for(let v=iz-1;v<=iz+1;v++){
          const k=key(u,v);
          let bucket=grid.get(k);
          if(!bucket)grid.set(k,bucket=[]);
          if(bucket[bucket.length-1]!==edge)bucket.push(edge);
        }
      }
    }
    if(length>=12){runs.push({length,spans});perimeter+=length;}
  }
  const limit=Math.min(1000,2*Math.floor(track.length/12));
  if(!limit)return out;
  const start=track.points[0],fx=Math.sin(start.yaw),fz=Math.cos(start.yaw);
  const interval=Math.max(12,perimeter/limit);
  for(const {length,spans} of runs){
    const count=Math.floor(length/interval);
    let index=0;
    for(let i=0;i<count;i++){
      const along=(i+.5)*length/count;
      while(index+1<spans.length && spans[index+1].start<=along)index++;
      const edge=spans[index],t=along-edge.start;
      const drain=i%4===0;
      const inset=drain?.72:.54;
      const x=edge.x+edge.dx*t-edge.dz*inset,z=edge.z+edge.dz*t+edge.dx*inset;
      // A disk covering the whole fixture must clear even the wide kerb
      // (0.08 + 0.55/2), including its 9 mm end cap. Skip tight corners.
      const radius=drain?.31:.13;
      // Leave the entire two-row timing stripe clear at the finish line.
      const dx=x-start.x,dz=z-start.z;
      if(Math.abs(dx*fx+dz*fz)<.6+radius && Math.abs(dx*fz-dz*fx)<(start.width??track.width)/2+radius)continue;
      const near=grid.get(key(Math.floor(x/CELL),Math.floor(z/CELL)))||[];
      let safe=true;
      for(const e of near){
        const u=x-e.x,v=z-e.z,s=u*e.dx+v*e.dz,h=u*e.dz-v*e.dx;
        const end=Math.max(0,-s,s-e.len);
        if(end*end+h*h < (.38+radius)**2 || (s>0 && s<e.len && h>0 && h<inset)){
          safe=false;break;
        }
      }
      if(!safe || out.some(p=>(p.x-x)**2+(p.z-z)**2<.65**2))continue;
      out.push({x,z,drain,yaw:Math.atan2(edge.dx,edge.dz)});
    }
  }
  return out;
}

// The ribbon can widen suddenly or turn back on itself, even where the
// nominal race width is narrow. Place lights once for both day and night.
export function raceLampSites(track,buildingClearance,waterClearance){
  const sites=[],points=track.points,road=trackSurface(track);
  const start=points[0],sx=Math.sin(start.yaw),sz=Math.cos(start.yaw);
  const count=Math.min(24,points.length);
  for(let i=0;i<count;i++){
    const at=Math.floor(i*points.length/count),step=Math.max(1,Math.floor(points.length/count/4));
    search:for(const shift of [0,step,-step]){
      const p=points[(at+shift+points.length)%points.length];
      const dx=-Math.cos(p.yaw),dz=Math.sin(p.yaw),width=p.width??track.width;
      for(const side of [1,-1]){
        for(const inset of [3,1.8,.95]){
          const distance=side*(width/2+inset);
          const x=p.x+dx*distance,z=p.z+dz*distance;
          const forward=(x-start.x)*sx+(z-start.z)*sz;
          const across=(x-start.x)*sz-(z-start.z)*sx;
          if(Math.abs(forward)<1.8&&Math.abs(across)<(start.width??track.width)/2+2.7)continue;
          if(road.clearance(x,z,1)<.7||sites.some(q=>(q.x-x)**2+(q.z-z)**2<16))continue;
          // The luminaire spans 2.6 metres. Its entire footprint must
          // clear mapped buildings, even if the slender post would fit.
          if(buildingClearance(x,z)<1.4||waterClearance(x,z)<.25)continue;
          sites.push({x,z,yaw:p.yaw,width,poolX:p.x+dx*side*width*.14,poolZ:p.z+dz*side*width*.14});
          break search;
        }
      }
    }
  }
  return sites;
}
