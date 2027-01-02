import * as T from 'three';
import {institutionLetters} from './RaisedInstitutionName';
import {Exterior,face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';
import type {ReferenceProfile} from './profiles.mjs';

export const POLICE_BLUE=0x133979;
const rail=0x586272;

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

// Gray render, white quoins and cornices from the 12 March 2019 article
// in profiles.mjs. The joinery and relief depths are visual estimates.
// Only replace the three stock windows on the reviewed two-storey return.
export function policeBayFinish(edge:FacadeEdge,height:number,profile:ReferenceProfile,
 add:(color:number,geometry:T.BufferGeometry)=>void){
 const w=edge.length;
 if(Math.abs(w-9.737)>.05||Math.abs(height-6.4)>.001)return false;
 const o=new Exterior(),f=face(edge),trim=profile.trim;
 const ledge=(color:number,x:number,y:number,width:number,h:number,out:number,back=0)=>
  o.ledge(f,color,x,y,width,h,out,back);

 // The letter backs start at 30 mm. Bed them in the rendered field;
 // keep the cornice below the roof rail and behind its projecting crest.
 ledge(profile.color,-w*.22,height-1.68,w/2-.75,1.29,.031);
 ledge(rail,0,height-.315,w,.045,.11);
 ledge(trim,0,height-.219,w,.15,.18);
 ledge(trim,0,height-.072,w,.144,.32);
 ledge(trim,0,3.3,w,.22,.32);
 ledge(trim,0,3.145,w,.09,.18);
 ledge(rail,0,.325,w,.65,.06);
 ledge(trim,0,.692,w,.084,.15);
 for(const side of [-1,1]){
  // Alternate short and long stones, with recessed mortar on the returns.
  for(const bottom of [.74,3.41]){
   const pitch=(bottom<1?3.10-bottom:height-.34-bottom)/6;
   for(let i=0;i<6;i++){
    const width=i%2?.42:.56;
    ledge(trim,side*(w-width)/2,bottom+(i+.5)*pitch,width,pitch-.024,.2);
   }
  }
 }
 for(const [x,y] of [[-w/4,1.9],[w/4,1.9],[w/4,5.1]]){
  // Keep the original 1.45 x 1.65 m glass. Side reveals sit outside
  // the pane, so an oblique view sees the frame instead of green edges.
  o.pane(f,0x28434a,x,y,1.45,1.65,.04);
  for(const s of [-1,1]){
   ledge(rail,x+s*.747,y,.044,1.65,.094);
   ledge(trim,x+s*.831,y,.124,1.65,.19);
   ledge(rail,x,y+s*.847,1.786,.044,.094);
  }
  const lintel=y>3?.09:.132;
  ledge(trim,x,y+.869+lintel/2,1.86,lintel,.237);
  ledge(trim,x,y-.938,1.94,.138,.34);
  ledge(rail,x,y-1.025,1.79,.036,.157);
  ledge(trim,x,y,.055,1.65,.117,.04);
  ledge(trim,x,y+.368,1.45,.056,.122,.04);
 }
 o.finish(add);
 return true;
}
