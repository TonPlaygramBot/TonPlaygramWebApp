import * as T from 'three';
import {Exterior,face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';

const stone=0xe0dcd0, shadow=0xafa99a, slate=0x3a4650, glass=0x28434a;
const outline=[[2979.88,732.33],[2992.63,736.95],[2986.01,748.27],
  [2975.94,745.05],[2974.74,743.92],[2973.64,742.89]];

// The roof silhouette is specific to the six retained corners. A replacement
// parcel must never leave the old dome or minaret behind in the city.
export function mahmutVrapi(p:number[][],edges:FacadeEdge[],h:number,
  add:(color:number,g:T.BufferGeometry)=>void){
  if(p.length!==outline.length||p.some(([x,z],i)=>x!==outline[i][0]||z!==outline[i][1])||
    Math.abs(h-6.8)>.01)return false;
  const o=new Exterior();
  for(const e of edges){
    const f=face(e);
    o.ledge(f,shadow,0,.28,e.length,.56,.09);
    o.ledge(f,shadow,0,h-.19,e.length+.08,.115,.13);
    o.ledge(f,stone,0,h-.055,e.length+.11,.11,.16);
    // Only the long wall visible on the approach from Çollakët.
    if(e.nx>.8&&e.nz>0&&e.length>12){
      for(const u of [-3.48,0,3.48]){
        o.ledge(f,shadow,u,3.35,.89,4.48,.08);
        o.pane(f,glass,u,3.35,.65,4.24,.086);
        o.pane(f,stone,u,3.35,.055,4.24,.094);
        for(const y of [2.06,3.35,4.64])o.pane(f,stone,u,y,.65,.065,.094);
      }
    }
    // OSM entrance at the cut corner, off the main elevation.
    if(e.a[0]===2974.74||e.b[0]===2974.74){
      o.pane(f,shadow,0,1.33,e.length-.06,2.66,.08);
      o.pane(f,glass,0,1.22,e.length-.29,2.44,.1);
    }
  }
  o.finish(add);
  const x=2982.86,z=740.29;
  const drum=(c:number,px:number,pz:number,y:number,r:number,rt:number,dy:number,n=16)=>{
    add(c,new T.CylinderGeometry(rt,r,dy,n,1,true).translate(px,y+dy/2,pz));
  };
  drum(shadow,x,z,h,4.95,4.95,.23,32);
  drum(slate,x,z,h+.23,5.01,4.82,.19,32);
  add(slate,new T.SphereGeometry(4.82,32,10,0,Math.PI*2,0,Math.PI/2)
    .scale(1,.71,1).translate(x,h+.42,z));
  drum(0xb19655,x,z,h+3.81,.085,0,.58,8);
  // The shaft sits inside the northeast corner. The flared gallery,
  // parapet and cap share the shell's colour batches.
  const tx=2990.21,tz=737.82;
  drum(stone,tx,tz,h,1.04,.83,5.85);
  drum(shadow,tx,tz,h+5.85,.83,1.24,.52);
  drum(stone,tx,tz,h+6.37,1.24,1.24,.7);
  drum(shadow,tx,tz,h+7.07,1.24,.76,.06);
  drum(stone,tx,tz,h+7.13,.76,.69,4.41);
  drum(slate,tx,tz,h+11.54,.78,0,4.24);
  return true;
}
