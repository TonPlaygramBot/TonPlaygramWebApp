import * as T from 'three';
import {Exterior,face,type Face} from './CentralArchitecture';
import {institutionLetters} from './RaisedInstitutionName';
import type {FacadeEdge} from './sourceCore.mjs';

type Add=(colour:number,g:T.BufferGeometry)=>void;
export const MILLENNIUM_RED=0xae1824;
const ink=0x222329, stone=0xf0ede2, joint=0xb4aea0, glass=0x345663;

// The short walk from the garden terminates at the joint between two
// collinear edges. Keep that axis open and place the chairs on its south side.
function cinemaSeats(o:Exterior,f:Face){
  const seat=0x9b2029;
  for(let i=0;i<28;i++){
    const u=8.15+i*.178;
    const h=1.48+.56*Math.cos(i*.38)+.32*Math.sin(i*.18);
    const d=4.7+.43*Math.cos(i*.19);
    const silhouette=[[0,.075],[.62,.075],[.73,.43],[.58,.49],[.22,.49],[.1,h],[-.015,h]];
    // Extrude each rib instead of drawing a red wall across the forecourt.
    const points=(x:number)=>silhouette.map(([z,y])=>f(x,y,z+d));
    const a=points(u),b=points(u+.078);
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length;
      o.quad(seat,a[j],b[j],b[k],a[k]);
    }
    for(const [j,k,l] of [[0,1,2],[0,2,3],[0,3,4],[0,4,6],[4,5,6]]){
      o.triangle(seat,a[j],a[k],a[l]);
      o.triangle(seat,b[l],b[k],b[j]);
    }
  }
}

/** Photographs show the public garden elevation. Preserve the other mapped
 * walls and the original two-storey volume. No new interior or door collider. */
export function millenniumCinema(edges:FacadeEdge[],height:number,add:Add) {
  const start=edges.find(e=>Math.hypot(e.x-210.12,e.z-165.71)<.04&&e.nx<-.93);
  const end=edges.find(e=>Math.hypot(e.x-213.355,e.z-174.73)<.04&&e.nx<-.93);
  if(!start||!end||Math.abs(height-6.4)>.05)return false;
  const f=face({...start,x:209.26,z:163.32});
  const o=new Exterior();
  const width=start.length+end.length;
  // Horizontal courses, continuous cornice and a short raised centre.
  for(let i=1;i<13;i++)o.pane(f,joint,width/2,.46*i,width,.024,.036);
  o.ledge(f,joint,width/2,5.94,width,.13,.14);
  o.ledge(f,stone,width/2,6.15,width,.32,.24);
  o.ledge(f,stone,width/2,6.36,width,.085,.31);
  o.ledge(f,stone,7.04,6.73,12.75,.68,.14,-.26);
  o.ledge(f,joint,7.04,6.82,12.75,.04,.15);
  o.ledge(f,stone,7.04,7.11,12.9,.14,.24,-.26);
  // The paved landing and stepped treads are visual relief only.
  o.ledge(f,joint,9.68,.044,18.7,.088,6.4);
  for(let i=0;i<3;i++)o.ledge(f,ink,8.84,.15+i*.092,16.48,.095,1.15-i*.26);
  for(let j=0;j<4;j++){
    const u=2.48+j*4.53;
    o.ledge(f,ink,u,3.09,2.78,5.43,.085);
    o.pane(f,glass,u,4.58,2.56,2.2,.105);
    for(const side of [-1,1]){
      const x=u+side*1.82;
      o.ledge(f,stone,x,3.14,.27,5.57,.235);
      for(const y of [1.54,3.86,5.23])o.ledge(f,ink,x-side*.26,y,.12,.25,.158);
    }
    o.pane(f,ink,u,4.58,.09,2.25,.125);
    o.pane(f,ink,u,4.7,2.63,.09,.128);
    for(const side of [-1,1]){
      o.pane(f,0x28434a,u+side*.64,1.43,1.19,2.08,.105);
      o.ledge(f,joint,u+side*.12,1.39,.04,.56,.22,.097);
    }
    if(j>1)continue;
    for(let i=0;i<10;i++)o.pane(f,0x383537,u,2.58+i*.083,2.74,.063,.116);
    for(let i=0;i<8;i++){
      const arc=(n:number)=>f(u+.23*Math.cos(n*Math.PI/4+Math.PI/8),3.14+.23*Math.sin(n*Math.PI/4+Math.PI/8),.136);
      o.triangle(stone,f(u,3.14,.136),arc(i),arc(i+1));
    }
    const letters=institutionLetters(j?'MILLENNIUM':'KINEMA',.04);
    const size=letters.boundingBox!.getSize(new T.Vector3());
    add(MILLENNIUM_RED,letters.scale((j?2.47:1.63)/size.x,.246/size.y,1)
      .rotateY(start.yaw).translate(...f(u,2.745,.15)));
  }
  cinemaSeats(o,f);
  o.finish(add);
  return true;
}
