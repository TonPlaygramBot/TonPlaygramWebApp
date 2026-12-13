import * as T from 'three';
import {ROGNER_MAIN_ENTRANCE} from './entranceCore.mjs';
import type {FacadeEdge} from './sourceCore.mjs';
import type {ReferenceProfile} from './profiles.mjs';
type Add=(color:number,geometry:T.BufferGeometry)=>void;
type Wall=(edge:FacadeEdge,color:number,u:number,y:number,w:number,h:number,d:number,offset?:number)=>void;

/** Footprint-aligned exterior accents. The municipal corner is photo-estimated;
 * Rogner's main-door anchor is OSM node 6498475597. No internal layout is inferred. */
export function hotelMunicipalEntrances(profile:ReferenceProfile,edges:FacadeEdge[],add:Add,wall:Wall){
  if(!['city-hall','rogner'].includes(profile.style))return;
  const hotel=profile.style==='rogner';
  const anchor=hotel?[(ROGNER_MAIN_ENTRANCE.lon-19.8188)*111320*Math.cos(41.3275*Math.PI/180),(41.3275-ROGNER_MAIN_ENTRANCE.lat)*111320]:[39.1,-12.8];
  const candidates=edges.map(e=>{
    const u=Math.max(0,Math.min(e.length,(anchor[0]-e.a[0])*e.ux+(anchor[1]-e.a[1])*e.uz));
    return {e,u,d:Math.hypot(anchor[0]-e.a[0]-e.ux*u,anchor[1]-e.a[1]-e.uz*u)};
  }).sort((a,b)=>a.d-b.d);
  const found=candidates[0];if(!found)return;
  const {e,u}=found,glass=0x28434a,trim=profile.trim;
  if(hotel){
    // Bring the lobby frame clear of the generic street-level Juliet rails.
    wall(e,trim,u,2,4.5,3.9,.15,.49);wall(e,glass,u,1.9,3.9,3.6,.12,.61);
    for(const d of [-1.9,-1.25,0,1.25,1.9])wall(e,0xa9aba3,u+d,1.9,.06,3.6,.08,.7);
    for(const y of [.34,2.68,3.31])wall(e,0xa9aba3,u,y,3.9,.065,.075,.72);
    for(const sign of [-1,1])wall(e,0x87908e,u+sign*.11,1.34,.045,.89,.07,.793);
    // Retain the 6 × 3.8 m canopy. A narrow glass fan and paired supports
    // break up the reflections above the main door (OSM node 6498475597).
    for(const d of [-2.92,2.92])wall(e,0x485857,u+d,4.08,.15,.17,3.8,1.8);
    for(const o of [.12,1.26,2.51,3.58])wall(e,0x485857,u,4.08,5.8,.14,.10,o);
    for(const d of [-2.175,-.725,.725,2.175])wall(e,0x637674,u+d,4.13,1.36,.055,3.46,1.8);
    for(const d of [-1.45,0,1.45])wall(e,0xa9aba3,u+d,4.14,.075,.12,3.59,1.8);
    for(const d of [-2.6,2.6]){
      wall(e,0x87908e,u+d,2,.14,4,.14,3.35);
      wall(e,0x485857,u+d,.319,.29,.47,.29,3.35);
      for(const sign of [-1,1])wall(e,0xa9aba3,u+d+sign*.105,2.21,.041,3.54,.074,3.35);
    }
    wall(e,0xb8b1a0,u,.1,6,.2,4.3,1.75);
    wall(e,0x485857,u,.206,2.86,.018,1.01,1.37);
    rognerBow(profile,edges,add,wall);
  }else{
    wall(e,0xa45e43,u,3.6,5.6,7,.08,.11);
    wall(e,trim,u,2.2,3.4,4.4,.16,.25);wall(e,0x263f34,u,2,2.7,3.8,.10,.38);
    for(const d of [-1.75,1.75]){wall(e,trim,u+d,2.3,.38,4.6,.45,.44);wall(e,trim,u+d,4.7,.65,.23,.62,.52);}
    wall(e,trim,u,4.9,4.5,.22,.55,.44);
    const s=new T.Shape([new T.Vector2(-2.25,0),new T.Vector2(2.25,0),new T.Vector2(0,1.3)]);
    const yaw=Math.atan2(e.nx,e.nz),x=e.a[0]+e.ux*u,z=e.a[1]+e.uz*u;
    add(trim,new T.ShapeGeometry(s).rotateY(yaw).translate(x+e.nx*.73,5,z+e.nz*.73));
    for(const dy of [1.2,2,2.8])for(const d of [-.65,.65])add(0xa58d4f,new T.TorusGeometry(.16,.03,4,10).rotateY(yaw).translate(x+e.ux*d+e.nx*.47,dy,z+e.uz*d+e.nz*.47));
    for(let step=0;step<4;step++)wall(e,0x9a998b,u,.08*(4-step),4.3+step*.2,.16*(4-step),.75+step*.38,.55+step*.2);
    wall(e,trim,u,7.4,3.4,.26,1.05,.55);
  }
}

// The curved, vertically glazed bay and stepped cream cornices are visible
// in rogner-2019.jpg. Position the bay on the westernmost rounded return,
// keeping the entrance separate. Hue and dimensions are estimates.
function rognerBow(p:ReferenceProfile,edges:FacadeEdge[],add:Add,wall:Wall){
  const western=edges.filter(e=>e.nx<-.25).sort((a,b)=>a.x-b.x);
  const bow=western[0];
  if(!bow)return;
  for(const e of western){
    if(e.x>bow.x+18||e.length<.45)continue;
    // Clear the upper row of bedroom windows centred at 14.7 m.
    for(const y of [13.52,15.82])wall(e,p.trim,e.length/2,y,e.length+.04,.155,.48,.19);
    wall(e,0x87908e,e.length/2,15.95,e.length,.058,.12,.18);
    // Continuous belt along the segmented footprint, including short returns.
    wall(e,p.trim,e.length/2,4.0,e.length+.025,.168,.55,.19);
  }
  const radius=1.86,angle=1.36;
  const curve=(color:number,r:number,y:number,height:number,a:number,sweep:number)=>
    add(color,new T.CylinderGeometry(r,r,height,Math.ceil(sweep*10),1,true,a,sweep)
      .rotateY(bow.yaw).translate(bow.x,y,bow.z));
  curve(p.trim,radius,9.99,12.02,-angle,2*angle);
  for(const y of [4.08,7.34,10.57,13.8,15.86]){
    curve(p.trim,radius+.092,y,.15,-angle,2*angle);
  }
  for(let level=0;level<3;level++){
    for(let i=0;i<5;i++){
      const centre=(i-2)*.486,mid=5.85+level*3.21;
      curve(0x28434a,radius+.018,mid,2.63,centre-.181,.362);
      curve(0xa9aba3,radius+.037,mid+.318,.051,centre-.18,.36);
    }
  }
  // Slim frames and the rounded coping return to the stone shell.
  for(const sign of [-1,1]){
    const x=radius*Math.sin(angle)*sign;
    wall(bow,p.trim,bow.length/2+x,10,.16,12,.48,.207);
  }
  // Only the projecting sector needs a lid and a soffit. Keep both inside
  // the curved edges so neither disk extends through the hotel roof.
  for(const side of [-1,1]){
    const turn=side*Math.PI/2;
    const y=side>0?16.006:3.98;
    add(p.trim,new T.CircleGeometry(radius,28,-turn-angle,2*angle)
      .rotateX(-turn).rotateY(bow.yaw).translate(bow.x,y,bow.z));
  }
}
