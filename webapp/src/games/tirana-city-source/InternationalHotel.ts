import * as T from 'three';
import {Exterior,face,type Face} from './CentralArchitecture';
import {institutionLetters} from './RaisedInstitutionName';
import {facadeEdges,type FacadeEdge} from './sourceCore.mjs';
import type {ReferenceProfile} from './profiles.mjs';

// OSM relation 14601695 v2, part way 523969879 v7. These are also the inner
// nodes of the three-level podium in relation 14679392. WORLD metres, no
// repeated closing vertex. © OpenStreetMap contributors, ODbL 1.0.
export const hotelTower=[
  [.98,-253.74],[-33.9,-246.5],[-37.8,-265.29],[-20.95,-268.78],
  [-21.33,-270.61],[-11.5,-272.66],[-11.08,-270.64],[-2.89,-272.34],
  [-2.41,-270.01],[1.73,-270.86],[3.01,-264.67],[-1.12,-263.82]
];
type Add=(color:number,geometry:T.BufferGeometry)=>void;
const glazing=0x435c68,shade=0x28434a,frame=0x343735,gold=0xd9a641;
const recess=2;

function volume(ring:number[][],bottom:number,top:number){
  const outline=new T.Shape(ring.map(([x,z])=>new T.Vector2(x,-z)));
  return new T.ExtrudeGeometry(outline,{depth:top-bottom,bevelEnabled:false})
    .rotateX(-Math.PI/2).translate(0,bottom,0);
}

// Both inscriptions and four stars are visible in the 2015 CC0 photo.
// Reuse the city typeface. The material batches belong to ReferenceFacades.
function lettering(o:Exterior,e:FacadeEdge,y:number,d:number,width:number,h:number,color:number,add:Add){
  const f=face(e);
  const name=institutionLetters('TIRANA INTERNATIONAL HOTEL',h*.095);
  const size=name.boundingBox!.getSize(new T.Vector3());
  add(color,name.scale(width/size.x,h/size.y,1).rotateY(e.yaw).translate(...f(0,y,d)));
  const radius=h*.48;
  for(const n of [-1.5,-.5,.5,1.5]){
    const x=n*width*.16,cy=y+h*1.34;
    const point=(i:number)=>{
      const a=i*Math.PI/5,r=i%2?radius*.42:radius;
      return f(x-Math.sin(a)*r,cy+Math.cos(a)*r,d+.015);
    };
    o.ledge(f,gold,x,cy-radius*.76,radius*.11,radius,d,d-.08);
    for(let i=0;i<10;i++)o.triangle(gold,f(x,cy,d+.08),point(i),point(i+1));
  }
}

function tower(o:Exterior,p:ReferenceProfile,base:number,top:number,add:Add){
  const [front,...returns]=facadeEdges(hotelTower);
  const f=face(front),width=front.length;
  add(p.color,volume(hotelTower,base,top));
  // The photograph resolves twelve continuous blue strips, twenty lights
  // across. A few conspicuously dark panes interrupt the blue reflection.
  const darkPanes=[[2,4],[2,6],[5,4],[5,16],[5,18],[8,3],[10,1]];
  const step=(top-base)/12;
  for(let row=0;row<12;row++){
    const y=base+step*row;
    o.pane(f,frame,0,y+step*.33,width,step*.54,.022);
    for(let i=0;i<20;i++){
      const dark=darkPanes.some(([r,col])=>row===r&&col===i);
      o.pane(f,dark?shade:glazing,width*((i+.5)/20-.5),y+step*.33,width/20-.043,step*.52,.059);
    }
    o.ledge(f,p.trim,0,y+step*.80,width,step*.40,.21);
    o.pane(f,frame,0,y+step*.60,width,.044,.217);
  }
  // The small eastern projection has a dark screen in the reference.
  // Leave the unphotographed rear openings unspecified.
  for(const edge of returns){
    const side=face(edge);
    const screen=edge.a===hotelTower[8]||edge.a===hotelTower[9]||edge.a===hotelTower[10];
    if(screen)o.pane(side,shade,0,(top+base)/2,edge.length,top-base,.042);
    for(let level=1;level<12;level++){
      o.pane(side,screen?frame:p.trim,0,base+level*step-.11,edge.length,.22,.065);
    }
    o.ledge(side,screen?frame:p.trim,0,top-.11,edge.length,.22,.12);
  }
  const boardWidth=width*.59,boardHeight=width*.045;
  add(p.trim,new T.BoxGeometry(boardWidth,boardHeight,.38).rotateY(front.yaw)
    .translate(...f(0,top+boardHeight/2,-.29)));
  lettering(o,front,top+boardHeight/2,-.085,boardWidth*.91,boardHeight*.57,frame,add);
}

function windows(o:Exterior,f:Face,x:number,y:number,width:number,h:number,d:number,count:number){
  o.pane(f,frame,x,y,width,h,d);
  for(let i=0;i<count;i++){
    const u=x+width*((i+.5)/count-.5);
    o.pane(f,glazing,u,y,width/count-.075,h-.11,d+.028);
  }
}

// The square-facing wall has a recessed entrance and a sheltered open
// terrace. Set the solid backing wall inwards, then return stone around
// the openings so a side view sees the actual depth of the recesses.
function podium(o:Exterior,p:ReferenceProfile,footprint:number[][],top:number,add:Add){
  const edges=facadeEdges(footprint);
  const front=edges.find(e=>e.nz>.95&&e.length>40)!;
  const f=face(front),w=front.length,level=top/3;
  const backing=footprint.map(q=>q===front.a||q===front.b
    ?[q[0]-recess*front.nx,q[1]-recess*front.nz]:q);
  add(p.color,volume(backing,0,top));
  for(const e of edges){
    if(e===front)continue;
    const side=face(e);
    for(let i=1;i<=3;i++)o.ledge(side,p.trim,0,level*i-.16,e.length,.32,.105);
    if(e.nz>.95&&e.length>10){
      for(const i of [0,1])windows(o,side,0,level*(i+.45),e.length-.3,level*.69,.12,9);
    }
  }
  const entrance=w*.30,wing=(w-entrance)/2;
  for(const dir of [-1,1]){
    const x=dir*(w-wing)/2;
    o.ledge(f,p.color,x,level/2,wing,level,0,-recess);
    windows(o,f,x,level*.45,wing-1,level*.78,.05,7);
    o.ledge(f,p.trim,dir*(entrance/2+.35),level/2,.7,level,.18);
  }
  windows(o,f,0,1.5,entrance-.6,2.85,-recess+.06,8);
  for(let i=-2;i<=2;i++){
    const x=i*(entrance-.6)/8;
    o.ledge(f,p.trim,x,1.50,.095,2.82,-recess+.21,-recess);
    if(i===0)for(const dir of [-1,1])o.ledge(f,gold,dir*.18,1.25,.052,.78,-recess+.33,-recess+.09);
  }
  o.ledge(f,frame,0,level-.21,entrance+1.4,.49,2.65,-recess);
  o.ledge(f,glazing,0,level-.14,entrance+1.34,.72,2.71,2.62);
  lettering(o,front,level-.14,2.73,entrance,.49,gold,add);

  o.ledge(f,p.color,0,level*1.5,w,level,0,-recess);
  windows(o,f,0,level*1.48,w-.36,level*.71,.08,22);
  o.ledge(f,p.trim,0,level*2-.17,w,.36,.22);
  windows(o,f,0,level*2.48,w-.3,level*.68,-recess+.07,22);
  o.ledge(f,p.trim,0,level*2+.42,w,.84,.15,-.18);
  const rail=(x:number,dy:number)=>f(x,level*2+dy,-.18);
  o.quad(p.color,rail(w/2,0),rail(-w/2,0),rail(-w/2,.84),rail(w/2,.84));
  o.ledge(f,p.trim,0,top-.185,w+.18,.37,.61,-recess);
  for(let i=0;i<=7;i++){
    const x=(i/7-.5)*(w-1);
    add(glazing,new T.BoxGeometry(.36,level-.37,.36).rotateY(front.yaw)
      .translate(...f(x,level*2.5-.185,-.32)));
  }
}

/** One mapped hotel, supplementary tower geometry only above the podium.
 * The original outline and all gameplay heights stay in their source data. */
export function internationalHotel(footprint:number[][],profile:ReferenceProfile,add:Add){
  const o=new Exterior(),base=profile.shellHeight!;
  podium(o,profile,footprint,base,add);
  tower(o,profile,base,profile.height!,add);
  o.finish(add);
}
