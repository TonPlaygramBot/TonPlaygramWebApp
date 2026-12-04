import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const FENCE_STYLES = ['metal-rail','wire-mesh','wood-rail'] as const;
export type FenceStyle=(typeof FENCE_STYLES)[number];
const styles=new Set<string>(FENCE_STYLES);
export const isFenceStyle=(value:unknown):value is FenceStyle=>typeof value==='string'&&styles.has(value);

type Part=[x:number,y:number,z:number,w:number,h:number,d:number,turn?:number];
const make=(p:Part)=>new T.BoxGeometry(p[3],p[4],p[5]).rotateZ(p[6]??0).translate(p[0],p[1],p[2]);
const post=(x:number):Part=>[x,.48,0,.045,.96,.76];
const metal:(detail:boolean)=>Part[]=detail=>{
  const p:Part[]=[post(-.468),post(.468),[0,.26,0,.92,.043,.38],[0,.76,0,.92,.043,.38]];
  const n=detail?10:5;
  for(let i=0;i<n;i++){
    const x=-.4+i*(.8/(n-1));
    p.push([x,.53,0,.018,.73,.26]);
  }
  if(detail)for(const x of [-.468,.468])p.push([x,.974,0,.059,.032,1]);
  return p;
};
const mesh:(detail:boolean)=>Part[]=detail=>{
  const p:Part[]=[post(-.468),post(.468),[0,.20,0,.92,.035,.47],[0,.88,0,.92,.035,.47]];
  const n=detail?11:6;
  for(let i=0;i<n;i++)p.push([-.42+i*(.84/(n-1)),.53,0,.008,.66,.16]);
  for(const y of detail?[.34,.48,.62,.76]:[.40,.65])p.push([0,y,0,.92,.008,.16]);
  return p;
};
const wood=(detail:boolean):Part[]=>{
  const p:Part[]=[post(-.468),post(.468),[0,.27,0,.925,.095,.48],[0,.70,0,.925,.095,.48]];
  const n=detail?5:3;
  for(let i=0;i<n;i++)p.push([-.36+i*(.72/(n-1)),.53,.04,.050,.7,.25]);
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
