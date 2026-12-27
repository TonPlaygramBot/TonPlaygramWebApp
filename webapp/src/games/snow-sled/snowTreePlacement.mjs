// Neutral decorative placement only. Input is the existing published game plaza
// polygon/paths and current *sports* course. Never alter city or route geometry.
import {CHRISTMAS_TREE_RADIUS} from './SnowChristmasTree.mjs';
const CLEARANCE=CHRISTMAS_TREE_RADIUS+1;
const segDist=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],dd=dx*dx+dz*dz,
 t=dd?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/dd)):0;
 return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);};
const inside=(x,z,ring)=>{let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!=(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;};
const edgeDist=(x,z,ring)=>Math.min(...ring.map((a,i)=>segDist(x,z,a,ring[(i+1)%ring.length])));
const polygonClear=(x,z,ring)=>inside(x,z,ring)?-edgeDist(x,z,ring):edgeDist(x,z,ring);
const nearby=(x,z,a,b,pad)=>x>=Math.min(a[0],b[0])-pad&&x<=Math.max(a[0],b[0])+pad&&z>=Math.min(a[1],b[1])-pad&&z<=Math.max(a[1],b[1])+pad;
export function findSnowTreePlacement(world,route,{pointObstacles=[],plantedRings,buildingClearance,waterClearance}={}){
 const center=world.landmarks?.find(l=>l.id==='square');
 if(!Array.isArray(plantedRings)||!center||!Number.isFinite(center.x)||!Number.isFinite(center.z)||typeof buildingClearance!=='function'||typeof waterClearance!=='function'||!route?.project)return null;
 const plazas=world.areas?.filter(p=>inside(center.x,center.z,p))||[];
 if(plazas.length!==1)return null;
 const plaza=plazas[0],roads=world.roads.filter(r=>!r.tunnel&&!r.walk&&nearby(center.x,center.z,r.a,r.b,60+(r.w||0)/2));
 // Actual GroundDetailLayer subtracts broad plaza from its legacy park shapes.
 // Only the separately emitted local green islands are authoritative here.
 const parks=plantedRings.filter(p=>Array.isArray(p)&&p.length>=3);
 // The tree bed occupies broad open pedestrian plaza, never vehicle carriageway, flowerbed, planted
 // area, public sculpture, or the snow sport course. The source center is
 // preferred; deterministic nearest clear central-plaza alternative only.
 for(let radius=0;radius<=42;radius+=2){
  const n=radius===0?1:Math.max(8,Math.ceil(Math.PI*radius));
  for(let i=0;i<n;i++){
   const angle=2*Math.PI*i/n,x=center.x+Math.cos(angle)*radius,z=center.z+Math.sin(angle)*radius;
   if(!inside(x,z,plaza)||edgeDist(x,z,plaza)<CLEARANCE+2)continue;
   if(roads.some(r=>segDist(x,z,r.a,r.b)<(r.w||0)/2+CLEARANCE))continue;
   if(parks.some(p=>polygonClear(x,z,p)<CLEARANCE+2))continue;
   if(pointObstacles.some(q=>Math.hypot(x-q.x,z-q.z)<CLEARANCE+2+q.radius))continue;
   if(buildingClearance(x,z)<CLEARANCE||waterClearance(x,z)<CLEARANCE)continue;
   const q=route.project(x,z);if(!q||q.distance<route.widthAt(q.s)/2+CLEARANCE)continue;
   return {x,z,offsetFromPlazaCenter:radius};
  }
 }
 return null;
}
