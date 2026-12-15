import * as T from 'three';
import {FENCE_RAILS,POST_TOP,POST_WIDTH,postCenter} from './fenceProfile.mjs';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const FENCE_STYLES = ['metal-rail','wire-mesh','wood-rail'] as const;
export type FenceStyle=(typeof FENCE_STYLES)[number];
const styles=new Set<string>(FENCE_STYLES);
export const isFenceStyle=(value:unknown):value is FenceStyle=>typeof value==='string'&&styles.has(value);

type Part=readonly [x:number,y:number,z:number,w:number,h:number,d:number,turn?:number];
const make=(p:Part)=>new T.BoxGeometry(p[3],p[4],p[5]).rotateZ(p[6]??0).translate(p[0],p[1],p[2]);
function frame(style:FenceStyle,capped=false):Part[]{
  const h=capped?.96:POST_TOP;
  const parts:Part[]=[];
  for(const side of [-1,1]){
    parts.push([postCenter(side,POST_WIDTH),h/2,0,POST_WIDTH,h,.73]);
    if(capped)parts.push([postCenter(side,.064),(POST_TOP+h)/2,0,.064,POST_TOP-h,1]);
  }
  parts.push(...FENCE_RAILS[style]);
  return parts;
}
const metal:(detail:boolean)=>Part[]=detail=>{
  const p=frame('metal-rail',detail);
  const n=detail?10:5;
  for(let i=0;i<n;i++){
    const x=-.39+i*(.78/(n-1));
    p.push([x,.548,0,.018,.75,.26]);
  }
  return p;
};
const mesh:(detail:boolean)=>Part[]=detail=>{
  const p=frame('wire-mesh');
  const n=detail?11:6;
  for(let i=0;i<n;i++)p.push([-.42+i*(.84/(n-1)),.533,0,.008,.726,.16]);
  for(const y of detail?[.34,.48,.62,.76]:[.40,.65])p.push([0,y,0,.92,.008,.16]);
  return p;
};
const wood=(detail:boolean):Part[]=>{
  const p=frame('wood-rail');
  const n=detail?5:3;
  for(let i=0;i<n;i++)p.push([-.39+i*(.78/(n-1)),.492,.135,.075,.712,.275]);
  return p;
};

/** Artist-authored repeating modules, not a claim about a surveyed individual
 * fence. Return separate reusable near/far geometry only; no collider. */
export function fenceUnitGeometry(style:FenceStyle,detail:boolean):T.BufferGeometry {
  const parts=(style==='wire-mesh'?mesh:style==='wood-rail'?wood:metal)(detail).map(make);
  const out=mergeGeometries(parts);
  for(const p of parts)p.dispose();
  if(!out)throw Error('Unable to merge fence art');
  out.computeBoundingBox();
  return out;
}

export interface FenceVisualPanel {
 a:readonly [number,number];b:readonly [number,number];
 height:number;depth:number;style:FenceStyle;
}
/** Use fixed-width bays with no overhang, so already clipped openings stay open. */
export function fenceVisualBays(panel:FenceVisualPanel,ground:(x:number,z:number)=>number) {
 const [ax,az]=panel.a,[bx,bz]=panel.b,dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
 if(![ax,az,bx,bz,panel.height,panel.depth].every(Number.isFinite)||len<.34||len>8.02||
    panel.height<=0||panel.depth<=0||!isFenceStyle(panel.style))return [];
 const bays=Math.ceil(len/1.85),width=len/bays,yaw=Math.atan2(-dz,dx);
 return Array.from({length:bays},(_,i)=>{
   const x=ax+dx*(i+.5)/bays,z=az+dz*(i+.5)/bays;
   return {x,z,y:ground(x,z)-.025,width,yaw,height:panel.height,depth:panel.depth};
 }).filter(b=>Number.isFinite(b.y));
}
