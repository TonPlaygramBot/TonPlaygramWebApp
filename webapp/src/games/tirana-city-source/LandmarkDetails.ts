import * as T from 'three';
import type {ReferenceProfile} from './profiles.mjs';
import type {FacadeEdge} from './sourceCore.mjs';

type Add=(color:number,geometry:T.BufferGeometry)=>void;
type Box=(color:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw?:number)=>void;
type Wall=(e:FacadeEdge,color:number,u:number,y:number,w:number,h:number,d:number,offset?:number)=>void;

// OSM way 293898197, entrance=yes nodes 5890353500, 12077042686 and
// 2974748806. Each node is the seam between two existing facade segments.
// See docs/tirana-corridor-fronts.md. This is exterior trim only.
const tegEntrances=[[3115.912,4991.177],[3134.679,4942.352],[3296.938,4908.143]] as const;
function tegDoors(edges:FacadeEdge[],wall:Wall,frame:number){
 for(const [x,z] of tegEntrances){
  const left=edges.find(e=>e.b[0]===x&&e.b[1]===z);
  const right=edges.find(e=>e.a[0]===x&&e.a[1]===z);
  if(!left||!right||Math.min(left.length,right.length)<1.4||left.nx*right.nx+left.nz*right.nz<.98)continue;
  for(const edge of [left,right]){
   const u=(distance:number)=>edge===left?edge.length-distance:distance;
   wall(edge,0x294756,u(.57),1.4,1.14,2.72,.08,.28);
   wall(edge,frame,u(.57),2.79,1.14,.11,.15,.33);
   for(const d of [.039,1.1])wall(edge,frame,u(d),1.4,.075,2.72,.1,.35);
   wall(edge,frame,u(.57),1.06,1.14,.066,.08,.37);
   wall(edge,frame,u(.17),1.26,.052,.66,.1,.41);
  }
 }
}

// Abdi Toptani side of OSM 177186612. The two outer points are
// entrance=yes nodes 4900686006 and 5429166826. The four short faces
// between the two wings form a recess, not a third mapped entrance.
const toptaniNorth=[[329.67,11.13],[309.45,15.17],[307.27,19.21],[305.3,20.34],
 [302.76,20.3],[297.52,16.33],[268.77,20.87]] as const;

// Interpret the stepped, frosted cladding over recessed glazing in
// commons.wikimedia.org/wiki/File:Toptani_Shopping_Center.jpg (Ivanbranco,
// 2024-06-18). Widths, joint layout and door leaves are estimates. Leave
// the shell, access points, promenade and all other sides untouched.
function mallNorthFace(e:FacadeEdge,index:number,wall:Wall,glass:number,trim:number){
 const wing=index===20||index===25,frame=0xbac5c0;
 const edge=wing ? .12 : .15,span=e.length-2*edge,mid=e.length/2;
 const fromCorner=(u:number)=>index===25?e.length-u:u;
 if(!wing){
  wall(e,glass,mid,17.9,span,35.6,.08,.08);
  // Fit even the 2.27 m return. Original uniform bays missed it entirely.
  const n=Math.max(1,Math.round(span/1.65));
  for(let j=0;j<=n;j++)wall(e,trim,edge+.04+(span-.08)*j/n,17.9,.08,35.6,.08,.16);
  for(let y=3;y<35.7;y+=3)wall(e,frame,mid,y,span,.07,.08,.19);
  wall(e,trim,mid,.25,span,.34,.25,.16);
  return;
 }
 // Slim glazed grid below the overhanging panels. Fit each joint to its
 // exposed band instead of drawing concealed mullions behind the slabs.
 const open=[4.8,6.4,4.8,6.4,0,0];
 for(let floor=0;floor<open.length;floor++){
  const y=6*floor,w=open[floor],bottom=y+(floor===0 ? .76 : .025),top=y+(floor===5?5.7:5.975);
  const width=span-w;
  const u=fromCorner(edge+w+width/2);
  wall(e,trim,u,(top+bottom)/2,width,top-bottom,.44,.33);
  const panels=Math.ceil(width/1.8);
  for(let j=1;j<panels;j++){
   const seam=fromCorner(edge+w+width*j/panels);
   wall(e,glass,seam,(top+bottom)/2,.025,top-bottom,.04,.54);
   wall(e,frame,seam,bottom+.35,.082,.13,.04,.56);
  }
  if(floor>0)wall(e,glass,mid,y,span,.05,.04,.38);
  if(!w)continue;
  const n=Math.round(w/1.6),low=floor===0?3.15:y;
  wall(e,glass,fromCorner(edge+w/2),y+3,w,6,.08,.08);
  for(let j=0;j<=n;j++){
   wall(e,trim,fromCorner(edge+.035+(w-.07)*j/n),(low+y+6)/2,.07,y+6-low,.08,.15);
  }
  for(const h of [3,5.96])wall(e,trim,fromCorner(edge+w/2),y+h,w,.08,.08,.18);
 }
 const bay=open[0],door=fromCorner(edge+bay/2);
 wall(e,frame,fromCorner(edge+(span+bay)/2),.42,span-bay,.64,.46,.3);
 wall(e,frame,door,3.07,bay,.16,.32,.25);
 // Public Toptani advertising brochure, p.21: dark fascia above silver
 // framed glass. Apply a dark centre strip to the existing header, and
 // retain the silver margins. Static surface detail only; no new portal,
 // sliding mechanism or changes to the mapped shell.
 wall(e,glass,door,3.07,bay-.18,.085,.035,.425);
 for(const sign of [-1,1]){
  for(const dx of [1.20,2.34])wall(e,frame,door+sign*dx,1.55,.12,2.88,.25,.22);
  wall(e,frame,door+sign*.16,1.27,.05,.74,.08,.26);
 }
 wall(e,frame,door,1.55,.075,2.88,.08,.18);
 wall(e,frame,door,.16,bay,.14,.08,.2);
 // A slim shadow joint across the existing stone/metal sill, not a step.
 wall(e,glass,door,.16,bay-.12,.028,.025,.241);
}

// 51N4E, TID Tower, finishedt_029-tid-2017.jpg. Street glass runs to
// the pavement. Hang the stone fins from the existing first-storey grid.
function plazaGround(e:FacadeEdge,wall:Wall,glass:number,trim:number){
 const span=e.length-1.04,columns=Math.round(span/1.85),pitch=span/columns;
 wall(e,glass,e.length/2,1.78,span,3.36,.08,.18);
 wall(e,trim,e.length/2,.13,span,.1,.36,.24);
 wall(e,trim,e.length/2,3.39,span,.19,.54,.35);
 wall(e,trim,e.length/2,3.07,span,.055,.06,.27);
 for(let i=0;i<=columns;i++){
  const u=.52+i*pitch;
  wall(e,trim,u,1.73,.048,3.1,.08,.23);
  if(i>0&&i<columns&&i%2===1)wall(e,trim,u,2.64,.15,1.31,.56,.39);
 }
}

/** Batched facade details; colours and bay spacing are photo interpretations.
 * No per-window materials, textures, lights or animation loops. */
export function landmarkDetails(profile:ReferenceProfile,edges:FacadeEdge[],height:number,add:Add,box:Box,wall:Wall,centre:{x:number;z:number},abdiToptani=false) {
 const style=profile.style;
 if(style==='intercontinental'){
  const storey=height/33,podium=storey*3;
  for(const e of edges){
   if(e.length<.5)continue;
   // Contractor's south-facing gold / dark return composition; the actual
   // mapped outline is retained. Thin cladding is batched by four colours.
   const gold=e.nz>.25||e.nx<-.65,metal=gold?0xb58e45:0x303638;
   wall(e,metal,e.length/2,(height+podium)/2,e.length,height-podium,.08,.04);
   wall(e,0x293c47,e.length/2,podium*.47,e.length-.16,podium*.9,.08,.13);
   const columns=Math.max(1,Math.floor(e.length/2.7)),bay=e.length/columns;
   for(let floor=3;floor<33;floor++){
    const y=(floor+.5)*storey;
    for(let i=0;i<columns;i++){
     wall(e,0x293c47,(i+.5)*bay,y,bay*.68,storey*.66,.065,.14);
     wall(e,gold?0xd0ac64:0x515a5d,(i+.12)*bay,y,.065,storey*.75,.045,.2);
    }
   }
   for(let floor=3;floor<=33;floor++)wall(e,metal,e.length/2,floor*storey-.045,e.length,.09,.07,.18);
   wall(e,0x515a5d,e.length/2,podium,e.length,.22,.18,.12);
  }
  return true;
 }
 if(style==='downtown-one'){
  const storey=height/37,long=Math.max(...edges.map(e=>e.length));
  // The published design's relief is interpreted at facade scale; no survey
  // or exact apartment-by-apartment bay pattern is claimed.
  const widths=[1,2,3,3,4,3,4,3,2,3,2,1];
  for(const e of edges){
   if(e.length<2)continue;
   wall(e,0x355565,e.length/2,height/2,e.length-.12,height-.2,.08,.05);
   const columns=Math.max(1,Math.floor(e.length/3)),bay=e.length/columns;
   for(let floor=0;floor<37;floor++){
    const y=(floor+.5)*storey;wall(e,profile.trim,e.length/2,(floor+1)*storey,e.length,.16,.12,.13);
    for(let j=0;j<columns;j++){
     const u=(j+.5)*bay;wall(e,profile.trim,j*bay,y,.1,storey,.1,.15);
     const band=Math.floor((floor-5)/2),width=widths[band]||0;
     if(e.length>long*.8&&Math.abs(j-(columns-1)/2)<width/2){
      wall(e,profile.trim,u,y,bay*.92,storey*.92,1.05,.55);
      wall(e,0x3f6370,u,y,bay*.82,storey*.76,.08,1.12);
     }
    }
   }
  }
  return true;
 }
 if(!['grand','mangalem','delijorgji','studenti','studenti-renovated','teg','qtu','ring','toptani','sky','sheraton','stadium','plaza','congress'].includes(style))return false;
 const glass=0x365867,white=profile.trim;
 const mall=abdiToptani&&style==='toptani'&&height===36&&edges.length===33&&
  toptaniNorth.every(([x,z],i)=>edges[20+i].a[0]===x&&edges[20+i].a[1]===z);
 const plaza=abdiToptani&&style==='plaza'&&height===85&&edges.length===5&&
  edges[2].a[0]===248.86&&edges[2].a[1]===3.11&&edges[2].b[0]===218.16&&edges[2].b[1]===9.26;
 const broadToptaniEdge=style==='toptani'?edges.reduce<FacadeEdge|undefined>((best,e)=>!best||e.length>best.length?e:best,undefined):undefined;
 for(const e of edges){
  wall(e,white,e.length/2,height-.14,e.length,.28,.36,.09);
  if(e.length<1)continue;
  if(mall){
   const i=edges.indexOf(e);
   if(i>=20&&i<=25){mallNorthFace(e,i,wall,glass,white);continue;}
  }
  if(style==='stadium'){
   // Air Albania, 2024 exterior. Break the vertical runs at staggered
   // joints. Fit each strip between the existing slab and the roof trim.
   const low=height>50 ? .42 : 3.6, high=height-.32;
   const bays=Math.max(1,Math.round(e.length/1.84)),pitch=e.length/bays;
   wall(e,glass,e.length/2,(low+high)/2,e.length,high-low,.16,.11);
   wall(e,0x223445,e.length/2,low-.12,e.length,.24,.36,.18);
   const tones=[0x9d1632,0xde2f46,0x651c37];
   for(let i=0;i<bays;i++){
    const u=(i+.5)*pitch;
    const phase=(i*7+Math.round(e.a[0]))%3;
    const offset=(phase+3)%3;
    wall(e,0x223445,u,(low+high)/2,.13,high-low,.05,.203);
    for(let j=0,y=low-offset*1.45;y<high;j++,y+=4.4){
     const bottom=Math.max(low,y)+.055,top=Math.min(high,y+4.4)-.055;
     if(top-bottom<.25)continue;
     const k=(j+offset)%3;
     wall(e,tones[k],u,(top+bottom)/2,Math.min(.46*pitch,.33+k*.085),top-bottom,.35,.37+.045*k);
    }
   }
   continue;
  }
  if(style==='sheraton'){
   // Former Sheraton, MAK exterior of 2019. The curve is modeled as
   // many short chords. Keep glazing continuous through their joints.
   const start=height*.30,top=height-.25,span=top-start;
   const bays=Math.max(1,Math.round(e.length/2.15));
   const rows=Math.max(1,Math.round(span/3.2));
   wall(e,0x233c56,e.length/2,(start+top)/2,e.length,span,.14,.14);
   for(let j=0;j<rows;j++){
    const y=start+j*span/rows;
    wall(e,0x18293d,e.length/2,y+.23,e.length,.45,.04,.23);
    wall(e,0x4c6071,e.length/2,y+.46,e.length,.045,.06,.25);
   }
   for(let i=0;i<bays;i++)wall(e,0x4c6071,(i+.5)*e.length/bays,(top+start)/2,.049,span,.06,.25);
   wall(e,0x18293d,e.length/2,start-.13,e.length,.25,.3,.17);
   wall(e,white,e.length/2,start-.36,e.length,.16,.38,.19);
   if(e.length>=9){
    const span=Math.min(13,e.length*.69);
    wall(e,0x233c56,e.length/2,2.35,span,3.4,.16,.12);
    for(let i=1;i<Math.ceil(span/2);i++)
     wall(e,0x4c6071,(e.length-span)/2+span*i/Math.ceil(span/2),2.35,.07,3.4,.06,.22);
   }
   continue;
  }
  if(style==='ring'){
   const floor=3.2,start=.3;
   wall(e,0x3c737d,e.length/2,(height+start)/2,e.length,height-start-.4,.18,.17);
   for(let y=start;y<height;y+=floor)wall(e,0x273a43,e.length/2,y,e.length,.09,.16,.29);
   for(let u=.3;u<e.length;u+=2.15)wall(e,0x293f4b,u,(height+start)/2,.075,height-start,.13,.3);
   wall(e,0x2e3e45,e.length/2,height*.52,e.length,.55,1.4,.8);
   continue;
  }
  if(style==='qtu'){
   wall(e,0x293a40,e.length/2,height*.63,e.length,height*.7,.1,.1);
   wall(e,glass,e.length/2,height*.15,e.length-.2,height*.28,.1,.15);
   for(let y=height*.32+1.2;y<height-1;y+=2.5)for(let u=1.3;u<e.length-1;u+=2.5){
    const panel=new T.PlaneGeometry(1.67,1.67).rotateZ(Math.PI/4).rotateY(Math.atan2(e.nx,e.nz));
    panel.translate(e.a[0]+e.ux*u+e.nx*.24,y,e.a[1]+e.uz*u+e.nz*.24);add(0xb72e37,panel);
   }
   continue;
  }
  if(['teg','toptani'].includes(style)){
   const pitch=style==='toptani'?5:7;
   for(let y=2;y<height-1;y+=style==='toptani'?6:4){
    if(style==='toptani'){
     for(let u=pitch/2;u<e.length;u+=pitch){
      // Trim only the last partial bay. Full sills previously crossed the
      // next wall on the short, curved return towards Xhorxh Bush.
      const width=Math.min(4.4,e.length-(u-2.2)-.08),scale=width/4.4,centre=u-2.2+width/2;
      // Ground glazing on the broad existing commercial frontage only:
      // tall panes, slim seam and stone apron are exterior design details,
      // not a surveyed doorway or a new access point. Preserve the shell.
      // Short/angled returns and all upper bays retain the existing treatment.
      if(y===2&&e.length>=16&&e===broadToptaniEdge){
       const pane=3.8*scale,base=.35,top=5.35,paneH=top-base,paneY=(top+base)/2;
       wall(e,glass,centre,paneY,pane,paneH,.14,.15);
       wall(e,white,centre,.19,width,.26,.18,.4);
       // Existing pale panel colour, with the broad fins replaced by slim
       // applied jambs and one vertical meeting rail. No new material batch.
       for(const side of [-1,1]){
        wall(e,0xbac5c0,centre+side*(pane/2-.08*scale),paneY-.065,.16*scale,paneH-.13,.12,.29);
       }
       wall(e,0xbac5c0,centre,paneY-.065,.075*scale,paneH-.13,.12,.29);
       wall(e,0xbac5c0,centre,top-.065,pane,.13,.12,.29);
       // Transom segments terminate at jambs and centre mullion.
       const inner=pane/2-.1975*scale;
       for(const side of [-1,1])wall(e,0xbac5c0,centre+side*(.0375*scale+inner/2),3.12,inner,.095,.12,.29);
      }else{
       wall(e,glass,centre,y+1.2,3.8*scale,4.3,.14,.15);
       wall(e,white,centre,y-.95,width,.23,.8,.4);
       for(let i=0;i<3;i++)wall(e,0xbac5c0,centre+(-1.4+i*1.25)*scale,y+1.2,.5*scale,4.3,.12,.29);
      }
     }
    }else{
     wall(e,0x55595b,e.length/2,y,e.length,.55,.12,.1);
     if(y<3){
      wall(e,glass,e.length/2,y,e.length-.4,3.2,.1,.19);
      // Full-height fins need one pass, even on a three-band wall.
      for(let u=4;u<e.length-.08;u+=8)wall(e,white,u,height/2,.16,height-.3,.15,.22);
     }
    }
   }
   continue;
  }
  if(style==='sky'){
   for(let y=2;y<height-13;y+=3.2){
    wall(e,glass,e.length/2,y,e.length-.25,1.7,.1,.12);
    for(let u=1;u<e.length;u+=2.4){
     wall(e,white,u,y,.14,1.85,.15,.23);
     if(e.length>8&&Math.floor(u/2.4)%3===0)wall(e,Math.floor(y/3.2)%2?0xa8a99f:0xe0ddce,u,y,1.1,3.15,.15,.27);
    }
    wall(e,white,e.length/2,y+1.2,e.length,.22,.23,.19);
   }
   continue;
  }
  if(style==='congress'){
   wall(e,glass,e.length/2,height*.4,e.length-.2,height*.6,.1,.1);
   wall(e,glass,e.length/2,height*.82,e.length-.2,height*.24,.12,1.5);
   for(let u=.6;u<e.length;u+=8.5){
    wall(e,white,u,height*.3,.65,height*.6,.7,.7);
    for(const side of [-1,0,1]){
     const start=new T.Vector3(e.a[0]+e.ux*u+e.nx*.7,height*.5,e.a[1]+e.uz*u+e.nz*.7);
     const end=new T.Vector3(start.x+e.ux*side*2.7+e.nx*.9,height*.7,start.z+e.uz*side*2.7+e.nz*.9);
     const dir=end.clone().sub(start),g=new T.CylinderGeometry(.2,.23,dir.length(),6);
     g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize()));
     const mid=start.add(end).multiplyScalar(.5);g.translate(mid.x,mid.y,mid.z);add(white,g);
    }
   }
   for(let u=.6;u<e.length;u+=2.2)wall(e,white,u,height*.82,.11,height*.24,.16,1.65);
   wall(e,white,e.length/2,height-.3,e.length,.6,1.9,.65);
   continue;
  }
  const floor=style==='plaza'?3.4:3.2;
  const pitch=style==='plaza'?2.8:style==='mangalem'?3.6:3.8;
  const count=Math.max(1,Math.floor(e.length/pitch));
  for(let y=1.8;y<height-.9;y+=floor){
   if(plaza&&e===edges[2]&&y===1.8){plazaGround(e,wall,glass,white);continue;}
   if(style==='plaza'&&y>4&&e.length>=4){
    // TID Tower's architect describes an approximately half-open,
    // half-closed rough skin. Interpret the alternating angled stone
    // and glazed cells on the unchanged upper shell, not the entry level.
    // Panel pitch and relief are artistic estimates, not a facade survey.
    const inset=.52,span=e.length-2*inset;
    const columns=Math.max(2,Math.round(span/1.85)),cell=span/columns;
    const lower=y-floor/2+.06,upper=Math.min(y+floor/2-.06,height-.29);
    const h=upper-lower,level=Math.round((y-1.8)/floor);
    if(h>0)for(let i=0;i<columns;i++){
     const u=inset+(i+.5)*cell,w=cell-.08;
     if((level+i)%2===0){
      // Solid angled exterior slab; its maximum projection is less
      // than the existing boxed sill envelope. Four fitted corners keep
      // the prism within the current edge, clear of angled returns.
      const left=u-w/2,right=u+w/2,high=.69,low=.32;
      const a=i%2?high:low,b=i%2?low:high;
      const corners=[[left,.08],[right,.08],[right,b],[left,a]];
      const panel=new T.Shape(corners.map(([v,d])=>new T.Vector2(
       e.a[0]+e.ux*v+e.nx*d,-(e.a[1]+e.uz*v+e.nz*d))));
      add(white,new T.ExtrudeGeometry(panel,{depth:h,bevelEnabled:false,steps:1})
       .rotateX(-Math.PI/2).translate(0,lower,0));
     }else{
      // Tall reflectant pane stays opaque-backed like the existing model.
      // Reuse the existing weather-aware commercial glass material.
      wall(e,glass,u,(lower+upper)/2,w,h,.08,.24);
      wall(e,white,u,(lower+upper)/2,.045,h,.08,.30);
     }
    }
    continue;
   }
   if(['grand','delijorgji','sheraton'].includes(style))wall(e,white,e.length/2,y-1.2,e.length,.35,.24,.22);
   for(let i=0;i<count;i++){
    const u=(i+.5)*e.length/count,w=Math.min(1.85,e.length/count-.45);
    if(w<.3)continue;
    const trim=style==='grand'?0xc3708c:white;
    wall(e,trim,u,y,w+.28,2.1,.15,.13);
    wall(e,glass,u,y,w,1.85,.08,.24);
    wall(e,white,u,y,.065,1.85,.1,.29);
    if(style==='mangalem'&&(i+Math.round(y/floor))%3===0)wall(e,white,u,y,w,1.85,.1,.34);
    if(style==='studenti-renovated'&&e.length>20){
     wall(e,0xab2939,u,y,w+.65,2.4,.08,.3);
     wall(e,0xf0eee8,u,y-.75,w+.7,.85,1.05,.78);
     wall(e,0xf0eee8,u-w/2-.25,y,.2,3.15,1.05,.78);
    }
    if(style==='delijorgji'&&i%3===0)wall(e,0xb16b50,u,y,w+.2,3.2,.16,.2);
    if(['grand','delijorgji'].includes(style)&&i%3!==0&&y>4){
     wall(e,white,u,y-1,w+1.1,.18,1.3,.63);
     wall(e,0x647270,u,y-.5,w+1,.075,.06,1.22);
     for(let k=0;k<5;k++)wall(e,0x647270,u-(w+.8)/2+k*(w+.8)/4,y-.72,.025,.44,.05,1.22);
    }
    if(style==='plaza'){
     wall(e,white,u-w/2-.26,y,.34,3.4,.62,.4);
     wall(e,white,u,y-1.15,w+.65,.7,.65,.4);
    }
   }
  }
  if(style==='grand'&&e.length>8){
   for(let u=1;u<e.length;u+=1.3)wall(e,0x826549,u,height+.5,.1,.12,2,.55);
   for(const u of [1,e.length-1])wall(e,0x826549,u,height+.1,.1,.8,.1,1.4);
  }
 }
 if(style==='sky'){
  // The mechanism is 22.5 m across; enclosing roof diameter and vertical
  // dimensions below are photo estimates, not manufacturer's measurements.
  const radius=12.3;
  add(glass,new T.CylinderGeometry(7,7,3.3,40).translate(centre.x,height-10.3,centre.z));
  add(white,new T.CylinderGeometry(radius-.8,8,2.4,40).translate(centre.x,height-7.5,centre.z));
  add(glass,new T.CylinderGeometry(radius,radius-.8,2.5,40).translate(centre.x,height-5.05,centre.z));
  add(white,new T.ConeGeometry(radius+.5,3.2,40).translate(centre.x,height-2.2,centre.z));
  box(white,centre.x,height+.5,centre.z,.15,2,.15);
  for(let i=0;i<32;i++){
   const a=i*Math.PI/16;
   box(white,centre.x+Math.cos(a)*(radius-.35),height-5,centre.z+Math.sin(a)*(radius-.35),.11,2.5,.11);
  }
 }
 if(style==='teg'){
  tegDoors(edges,wall,white);
  // Retain the original canopy as scenery. None of the three mapped door
  // nodes identifies which entrance has the photographed canopy.
  const e=[...edges].filter(e=>e.length>22).sort((a,b)=>b.nz-a.nz||b.length-a.length)[0];
  if(e){
   const u=e.length/2,w=Math.min(26,e.length-2),h=height-.7;
   wall(e,glass,u,h/2,w,h,.3,.3);
   for(let x=-w/2;x<=w/2;x+=2.5)wall(e,white,u+x,h/2,.1,h,.16,.55);
   wall(e,white,u,h,w+3,.2,9,4);
   for(let x=-w/2;x<=w/2;x+=2.5)wall(e,0x798e91,u+x,h+.15,.11,.13,9,4);
   for(const side of [-1,1]){
    const p=new T.Vector3(e.a[0]+e.ux*u+e.nx*6,.1,e.a[1]+e.uz*u+e.nz*6);
    const q=new T.Vector3(p.x+e.ux*side*w*.4,h,p.z+e.uz*side*w*.4);
    const direction=q.clone().sub(p);const geometry=new T.CylinderGeometry(.14,.18,direction.length(),6);
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.clone().normalize()));
    geometry.translate(...p.add(q).multiplyScalar(.5).toArray() as [number,number,number]);add(white,geometry);
   }
  }
 }
 return true;
}
