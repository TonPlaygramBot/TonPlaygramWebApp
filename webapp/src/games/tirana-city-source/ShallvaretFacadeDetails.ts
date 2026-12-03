import * as T from 'three';
import type {FacadeEdge} from './sourceCore.mjs';

type Add=(color:number,g:T.BufferGeometry)=>void;
type Wall=(e:FacadeEdge,color:number,u:number,y:number,w:number,h:number,d:number,offset?:number)=>void;
const CORAL=0xa77567, CREAM=0xc5b8a2, GLAZING=0x34414a, IRON=0x333732;

// East-facing residential wing near the Lana corner; do not propagate the
// photograph's palette or arched heads to unverified courtyard or south faces.
export function shallvaretFacadeEdge(e:FacadeEdge) {
 return e.nx>.95&&e.length>30&&e.length<40&&Math.min(e.a[1],e.b[1])>370&&Math.max(e.a[1],e.b[1])<410;
}

export function shallvaretFacadeDetails(e:FacadeEdge,height:number,add:Add,wall:Wall) {
 if(!shallvaretFacadeEdge(e)||height<8)return false;
 // Visible residential details only: do not overlay ground-floor retail or
 // claim the apparent dark bays are walkable openings. Exact pitch is authored.
 const strip=(color:number,u:number,y:number,w:number,h:number,d:number,offset:number)=>wall(e,color,u,y,w,h,d,offset);
 const arch=(color:number,u:number,base:number,width:number,stem:number,offset:number)=>{
  const r=width*.5, shape=new T.Shape()
   .moveTo(-r,0).lineTo(r,0).lineTo(r,stem)
   .absarc(0,stem,r,0,Math.PI,false).lineTo(-r,0).closePath();
  add(color,new T.ShapeGeometry(shape,8).rotateY(Math.atan2(e.nx,e.nz))
   .translate(e.a[0]+e.ux*u+e.nx*offset,base,e.a[1]+e.uz*u+e.nz*offset));
 };
 strip(CORAL,e.length/2,height*.655,e.length-.1,height*.61,.05,.04);
 strip(CREAM,e.length/2,height-.20,e.length+.02,.36,.22,.08);
 strip(CREAM,e.length/2,height*.34,e.length-.1,.23,.20,.07);
 const n=Math.floor(e.length/3.85), pitch=e.length/n;
 for(let i=0;i<n;i++){
  const u=(i+.5)*pitch, y=height*.43;
  arch(CREAM,u,y,1.20,.96,.155);
  arch(GLAZING,u,y+.10,1.00,.88,.163);
  strip(CREAM,u,y-.035,1.28,.11,.25,.13);
  strip(CREAM,u,height*.82,1.24,1.15,.05,.115);
  strip(GLAZING,u,height*.82,1.03,.93,.05,.155);
  if(i%3!==1){
   const d=i%3===0?.40:.22;
   strip(CREAM,u,height*.73,1.47,.10,d+.18,d*.5+.10);
   const railDepth=d+.13;
   for(let j=-3;j<=3;j++)strip(IRON,u+j*.20,height*.77,.027,.61,.225,railDepth);
   strip(IRON,u,height*.81,1.46,.048,.225,railDepth);
  }
 }
 return true;
}
