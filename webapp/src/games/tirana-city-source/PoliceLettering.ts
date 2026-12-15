import * as T from 'three';
import {institutionLetters} from './RaisedInstitutionName';
import type {FacadeEdge} from './sourceCore.mjs';

export const POLICE_BLUE=0x133979;

// Sami Frashëri, OSM 361451879. The short return to the north of the
// long street elevation bears both inscriptions. The dated reference
// in profiles.mjs shows the lettering by day. Brightness is art-directed.
export function policeNameBay(edges:FacadeEdge[]){
  return edges.find(e=>e.nx<-.9&&Math.hypot(e.x+468.97,e.z-382.995)<.05);
}

export function policeLettering(edge:FacadeEdge,height:number,
 add:(color:number,geometry:T.BufferGeometry)=>void){
 const place=(geometry:T.BufferGeometry,color:number,x:number,y:number,offset:number)=>{
  // Local +X is right when seen from the street, independent of winding.
  add(color,geometry.rotateY(edge.yaw).translate(
   edge.x+edge.nx*offset+edge.nz*x,y,edge.z+edge.nz*offset-edge.nx*x));
 };
 const line=(text:string,x:number,y:number,w:number,h:number,d:number,offset:number)=>{
  const g=institutionLetters(text,d);
  const size=g.boundingBox!.getSize(new T.Vector3());
  g.scale(w/size.x,h/size.y,1);
  place(g,POLICE_BLUE,x,y,offset);
 };
 const w=edge.length;
 line('POLICIA E SHTETIT',.48,height+.50,w-1.55,.72,.113,-.05);
 // The screen-left bay above the ground-floor window is a solid panel.
 const x=-w*.22;
 line('DREJTORIA E POLICISË',x,height-1.40,w/2-1.03,.34,.046,.03);
 line('TIRANË',x,height-1.96,1.40,.34,.046,.03);
 const rail=0x586272;
 place(new T.BoxGeometry(w-.36,.095,.17),rail,0,height+.089,-.025);
 for(const x of [-.39,-.19,0,.19,.39])
  place(new T.BoxGeometry(.055,.54,.05),rail,w*x,height+.255,-.102);
 // Small two-tone relief at the start of the roof text. No downloaded crest.
 const badge=new T.Shape();
 badge.moveTo(-.426,.413);badge.lineTo(.426,.413);badge.lineTo(.372,-.113);
 badge.quadraticCurveTo(.31,-.302,0,-.464);badge.quadraticCurveTo(-.31,-.302,-.372,-.113);
 badge.closePath();
 const tile=new T.ExtrudeGeometry(badge,{depth:.10,bevelEnabled:false,curveSegments:5});
 const inset=tile.clone().scale(.74,.74,.38);
 place(tile,POLICE_BLUE,-w/2+.622,height+.55,-.053);
 place(inset,0xc53936,-w/2+.622,height+.55,.048);
}
