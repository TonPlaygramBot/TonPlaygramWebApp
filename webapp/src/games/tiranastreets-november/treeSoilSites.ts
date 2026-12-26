import {bounds,inside,spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';
import {coversCrossing} from '../tirana-street-detail/sharedRoadDetails.mjs';
import type {TreeSoilSeed,TreeSoilPlacement} from '../tirana-neighbourhood/sidewalkTreeSoil';
import {onCarriageway,roadsNear} from './shared/streetLayout.mjs';
import {WORLD} from './shared/world.mjs';

type XY=readonly [number,number];
const naturalZone=/(?:median|island|roundabout|lana-verge|square-garden|river-bank)/i;
const corners=(x:number,z:number,h:number):XY[]=>[[x-h,z-h],[x+h,z-h],[x+h,z+h],[x-h,z+h]];
const segmentIntersects=(a:XY,b:XY,x:number,z:number,h:number)=>{
 let lo=0,hi=1;
 for(const axis of [0,1] as const){
  const center=axis===0?x:z,p=a[axis],delta=b[axis]-p;
  if(Math.abs(delta)<1e-10){if(Math.abs(p-center)>h)return false;continue;}
  const t=(center-h-p)/delta,u=(center+h-p)/delta;
  lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
  if(lo>hi)return false;
 }
 return true;
};
export function treeSoilIntersectsPark(ring:number[][],x:number,z:number,h:number){
 return corners(x,z,h).some(([u,v])=>inside(u,v,ring))||
   ring.some((p,i)=>segmentIntersects(p as [number,number],ring[(i+1)%ring.length] as [number,number],x,z,h));
}
function offset(road:Road,x:number,z:number){
 const dx=road.b[0]-road.a[0],dz=road.b[1]-road.a[1],len=Math.hypot(dx,dz);
 if(len<2)return;
 const ux=dx/len,uz=dz/len,rx=x-road.a[0],rz=z-road.a[1],along=rx*ux+rz*uz;
 if(along<-.12||along>len+.12)return;
 const side=-rx*uz+rz*ux;
 if(Math.abs(side)>road.w/2+8||Math.abs(side)<road.w/2-.08)return;
 return {ux,uz,side};
}
export function treeSoilOnPairedMedian(roads:readonly Road[],x:number,z:number){
 const lines=roads.flatMap(r=>{
  if(r.oneway!==true||r.walk||r.cycle||r.bridge||r.tunnel||!r.name)return [];
  const o=offset(r,x,z);return o?[{...o,r}]:[];
 });
 return lines.some((a,i)=>lines.slice(i+1).some(b=>a.r.name===b.r.name&&
  a.ux*b.ux+a.uz*b.uz<-.93&&a.side*b.side>0&&Math.abs(a.side)+Math.abs(b.side)<=a.r.w/2+b.r.w/2+9));
}
export function makeTreeSoilVeto(){
 const parks:(x:number,z:number,pad:number)=>typeof WORLD.parks=spatialIndex(WORLD.parks,bounds,64);
 return (tree:TreeSoilSeed,h:number,placement?:TreeSoilPlacement)=>{
  const p=placement??{x:tree.x,z:tree.z,angle:0}, {x,z}=p;
  const c=Math.cos(p.angle),s=Math.sin(p.angle),extent=h*(Math.abs(c)+Math.abs(s));
  const ring=corners(0,0,h).map(([u,v])=>[x+u*c-v*s,z+u*s+v*c] as XY);
  return naturalZone.test(tree.zone??'')||treeSoilOnPairedMedian(roadsNear(tree.x,tree.z),tree.x,tree.z)||
    parks(x,z,extent+.025).some(r=>treeSoilIntersectsPark(r.map(([u,v])=>{
     const a=u-x,b=v-z;return [a*c+b*s,-a*s+b*c];
    }),0,0,h))||
    ring.some(([u,v])=>onCarriageway(u,v,.018))||onCarriageway(x,z,.018)||
    coversCrossing([...ring[0]],[...ring[2]],.28,.45)||coversCrossing([...ring[1]],[...ring[3]],.28,.45);
 };
}
