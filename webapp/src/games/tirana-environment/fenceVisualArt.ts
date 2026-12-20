import * as T from 'three';
import {FENCE_RAILS,POST_TOP,fenceBeam,fencePost,ironPickets,postCenter,wireLattice} from './fenceProfile.mjs';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const FENCE_STYLES = ['metal-rail','wire-mesh','wood-rail'] as const;
export type FenceStyle=(typeof FENCE_STYLES)[number];
const styles=new Set<string>(FENCE_STYLES);
export const isFenceStyle=(value:unknown):value is FenceStyle=>typeof value==='string'&&styles.has(value);

/** Artist-authored repeating modules, not a claim about a surveyed individual
 * fence. Return separate reusable near/far geometry only; no collider. */
export function fenceUnitGeometry(style:FenceStyle,detail:boolean,rise=0):T.BufferGeometry {
  const parts:T.BufferGeometry[]=[];
  const capped=style==='metal-rail'&&detail;
  const height=capped?.96:POST_TOP;
  for(const side of [-1,1]){
    parts.push(fencePost(side,height));
    if(capped)parts.push(new T.BoxGeometry(.064,POST_TOP-height,1)
      .translate(postCenter(side,.064),(POST_TOP+height)/2,0));
  }
  const [lower,upper]=FENCE_RAILS[style];
  parts.push(fenceBeam(lower,rise),fenceBeam(upper));
  if(style==='metal-rail')parts.push(...ironPickets(detail,rise));
  else if(style==='wire-mesh')parts.push(wireLattice(detail,rise));
  else {
    const n=detail?5:3;
    for(let i=0;i<n;i++)parts.push(new T.BoxGeometry(.075,.712,.275)
      .translate(-.39+i*(.78/(n-1)),.492,.135));
  }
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
