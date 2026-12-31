import * as T from 'three';
import {rognerCanopy,rognerRoof} from './RognerRoof';
import {eagleSilhouette} from './EagleSilhouette';
import {Exterior,face} from './CentralArchitecture';
import {bashkiaFront} from './BashkiaFront';
import {ROGNER_MAIN_ENTRANCE} from './entranceCore.mjs';
import type {FacadeEdge} from './sourceCore.mjs';
import type {ReferenceProfile} from './profiles.mjs';
type Add=(color:number,geometry:T.BufferGeometry)=>void;
type Wall=(edge:FacadeEdge,color:number,u:number,y:number,w:number,h:number,d:number,offset?:number)=>void;

/** Footprint-aligned exterior accents. The municipal corner is photo-estimated;
 * Rogner's main-door anchor is OSM node 6498475597. No internal layout is inferred. */
export function hotelMunicipalEntrances(profile:ReferenceProfile,edges:FacadeEdge[],add:Add,wall:Wall,height:number,shutterRelief=false,municipalDetail=shutterRelief){
  if(profile.style==='rogner-canopy'){
    rognerCanopy(edges,add,height);
    return true;
  }
  if(!['city-hall','rogner'].includes(profile.style))return;
  const hotel=profile.style==='rogner';
  const anchor=hotel?[(ROGNER_MAIN_ENTRANCE.lon-19.8188)*111320*Math.cos(41.3275*Math.PI/180),(41.3275-ROGNER_MAIN_ENTRANCE.lat)*111320]:[39.1,-12.8];
  const candidates=edges.map(e=>{
    const u=Math.max(0,Math.min(e.length,(anchor[0]-e.a[0])*e.ux+(anchor[1]-e.a[1])*e.uz));
    return {e,u,d:Math.hypot(anchor[0]-e.a[0]-e.ux*u,anchor[1]-e.a[1]-e.uz*u)};
  }).sort((a,b)=>a.d-b.d);
  const found=candidates[0];if(!found)return;
  const {e,u}=found,glass=0x28434a,trim=profile.trim;
  if(!hotel){
    bashkiaFront(profile,edges,e,u,height,add,shutterRelief,municipalDetail);
    return true;
  }
  // The glazed lobby sits behind the separately mapped open canopy.
  wall(e,trim,u,2,4.5,3.9,.15,.49);wall(e,glass,u,1.9,3.9,3.6,.12,.61);
  for(const d of [-1.9,-1.25,0,1.25,1.9])wall(e,0xa9aba3,u+d,1.9,.06,3.6,.08,.7);
  for(const y of [.34,2.68,3.31])wall(e,0xa9aba3,u,y,3.9,.065,.075,.72);
  for(const sign of [-1,1])wall(e,0x87908e,u+sign*.11,1.34,.045,.89,.07,.793);
  wall(e,0xb8b1a0,u,.1,6,.2,4.3,1.75);
  wall(e,0x485857,u,.206,2.86,.018,1.01,1.37);
  rognerWindows(profile,edges,add);
  rognerBow(profile,add,height);
  rognerRoof(edges,add,height);
  return true;
}

// The entrance occupies two contiguous wall segments. The rest of the
// boulevard side has paired French windows with crossed Juliet rails,
// with a shallow horizontal row immediately below the cornice.
function rognerWindows(p:ReferenceProfile,edges:FacadeEdge[],add:Add){
  const o=new Exterior(),iron=0x363c3a,glass=0x28434a;
  for(const e of edges){
    const f=face(e),w=e.length;
    const street=e.x<195 && (e.nx<-.2 || e.nz<-.8);
    const lobby=street && Math.abs(e.z-756.51)<2 && e.x<177;
    o.ledge(f,p.trim,0,15.85,w+.035,.22,.35);
    o.ledge(f,0x87908e,0,15.98,w+.035,.04,.39);
    o.ledge(f,p.trim,0,13.51,w+.04,.15,.24);
    o.ledge(f,p.trim,0,4.0,w+.03,.16,.29);
    if(w<2.55)continue;
    const bays=Math.max(1,Math.round(w/4.2)),step=w/bays;
    if(!lobby)o.pane(f,0xb8b1a0,0,1.96,w,3.91,.03);
    for(let i=0;i<bays;i++){
      const x=(i+.5)*step-w/2;
      if(!lobby){
        o.pane(f,p.trim,x,1.93,step*.65,2.32,.07);
        o.pane(f,glass,x,1.93,step*.65-.17,2.12,.09);
        o.pane(f,p.trim,x,1.93,.066,2.19,.12);
      }
      const pair=street && step>=3.12;
      for(let level=0;level<4;level++){
        const top=level===3,y=top?14.64:5.64+3.1*level;
        const h=top?1.33:2.35;
        const total=step*(top ? .92 : lobby ? .94 : pair ? .68 : .48);
        const width=pair?total/2-.097:total;
        for(const offset of pair?[-total/4,total/4]:[0]){
          const cx=x+offset;
          o.pane(f,p.trim,cx,y,width+.15,h+.17,.087);
          o.pane(f,glass,cx,y,width,h,.118);
          if(!top)o.pane(f,p.trim,cx,y-.34,width,.052,.137);
          if(!pair)o.pane(f,p.trim,cx,y,.066,h,.14);
          if(!street||top)continue;
          const b=y-h/2,t=b+.77;
          for(const v of [t,b])o.pane(f,iron,cx,v,width+.05,.055,.265);
          for(const dir of [-1,1]){
            const a=cx-dir*width/2,z=cx+dir*width/2;
            o.pane(f,iron,a,(b+t)/2,.043,.78,.265);
            o.quad(iron,f(a-.042,b,.257),f(a+.042,b,.257),f(z+.042,t,.257),f(z-.042,t,.257));
          }
        }
      }
    }
  }
  o.finish(add);
}

// Five short OSM edges around the north-west bow, between the straight
// runs carrying ROGNER and HOTEL. The fitted circle is local to this bay,
// roughly 17 m north of the westernmost wall of the large crescent.
function rognerBow(p:ReferenceProfile,add:Add,height:number){
  const x=177.63,z=723.96,yaw=-2.18,radius=2.18;
  const curve=(color:number,r:number,y:number,h:number,a:number,sweep:number)=>
    add(color,new T.CylinderGeometry(r,r,h,Math.ceil(sweep*12),1,true,a,sweep)
      .rotateY(yaw).translate(x,y,z));
  add(p.trim,new T.CylinderGeometry(radius,radius,height+.57,48).translate(x,(height+.57)/2,z));
  add(0x87908e,new T.CylinderGeometry(radius+.045,radius+.045,.09,48).translate(x,height+.61,z));
  for(let level=0;level<4;level++){
    for(let i=0;i<5;i++){
      const centre=(i-2)*.483,mid=5.59+level*2.74;
      curve(0x28434a,radius+.025,mid,2.28,centre-.183,.366);
      curve(0xa9aba3,radius+.05,mid-.41,.062,centre-.18,.36);
      curve(p.trim,radius+.042,mid,2.3,centre-.014,.028);
    }
  }
  add(0x363c3a,eagleSilhouette(2.85,2.51,.116).rotateY(yaw).translate(x,height+1.9,z));
}
