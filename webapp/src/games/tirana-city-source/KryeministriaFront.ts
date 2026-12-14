import * as T from 'three';
import {Exterior,face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';
import type {ReferenceProfile} from './profiles.mjs';

type Add=(color:number,geometry:T.BufferGeometry)=>void;
type Wall=(edge:FacadeEdge,color:number,u:number,y:number,w:number,h:number,d:number,offset?:number)=>void;

// An original two-register limestone relief. The bundled exterior photograph
// establishes its location and proportions, not an exact copy of the carving.
// Model the raised forms as one chiseled surface, including the lower frieze.
function limestoneRelief(){
  const panel=new T.PlaneGeometry(5.84,7.76,42,54);
  const p=panel.getAttribute('position');
  const mound=(d:number)=>Math.sqrt(Math.max(0,1-d*d));
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    const upper=y> -1.25;
    const spacing=upper?1.86:.8;
    const col=Math.round(x/spacing);
    const u=(x-col*spacing)/spacing;
    const v=upper?(y+1.25)/5.13:(y+3.88)/2.63;
    const lean=Math.sin(col*4+1);
    const shoulder=u-.06*lean;
    const head=mound(Math.hypot((shoulder-.04*lean)/.158,(v-.832)/.102));
    const torso=mound(Math.hypot(shoulder/.31,(v-.57)/.215));
    const tunic=mound(Math.hypot(u/(.36-.16*v),(v-.376)/.2));
    const legs=mound(Math.hypot((Math.abs(u)-.147)/.134,(v-.149)/.196));
    const sleeves=mound(Math.hypot((Math.abs(shoulder)-.33)/.105,(v-.63-u*lean*.42)/.116));
    const folds=Math.sin(37*u+4*v+lean)*.024;
    const relief=Math.max(head,torso,tunic,legs*.8,sleeves);
    const edge=Math.min(1,2.92-Math.abs(x),v*12,(1-v)*12);
    p.setZ(i,Math.max(0,edge)*relief*((upper ? .36 : .23)+folds));
  }
  panel.computeVertexNormals();
  return panel;
}

// Frontage reference city-prime-minister.jpg. Three rows on the continuous
// boulevard face, independent of the footprint's split segments.
export function kryeministriaFront(e:FacadeEdge,profile:ReferenceProfile,add:Add,wall:Wall){
  const entry=e.length*.7,stone=profile.trim,glass=0x354e58,timber=0x655246;
  const span=entry-7;
  const count=7;
  const o=new Exterior(),f=face(e),mid=e.length/2,limestone=0xc5bfaa;
  // Staggered courses of the pale ashlar and the lower dressed plinth.
  // Keep the mortar behind the applied frames even on the split runs.
  for(let row=0;row<16;row++){
    const y=row*.931+.4;
    o.pane(f,limestone,0,y,e.length,.026,.013);
    for(let x=-mid+.97+(row%2)*.931;x<mid;x+=1.862)
      o.pane(f,limestone,x,y+.463,.026,.926,.014);
  }
  o.ledge(f,limestone,0,15.308,e.length,.265,.19);
  o.ledge(f,stone,0,15.578,e.length,.155,.336);
  o.ledge(f,stone,0,.731,e.length,1.18,.146);
  o.ledge(f,limestone,0,1.409,e.length,.176,.298);
  for(let i=0;i<25;i++){
    const x=e.length*((i+.5)/25-.5);
    o.pane(f,profile.color,x,15.316,.047,.24,.208);
    o.pane(f,limestone,x,.744,.027,1.201,.17);
  }
  // Variation in the dressed limestone is visible in the February 2026
  // street view. Keep the irregular warm blocks behind the mortar lines.
  for(let row=2;row<16;row++)for(let col=1;col<27;col++){
    const u=.97+(row%2)*.931+(col-.5)*1.862;
    const grain=(row*17+col*29+row*col)%11;
    if(grain>3||u+.91>e.length)continue;
    o.pane(f,grain<2?0xc9c1ae:0xd9d0bc,u-mid,row*.931+.863,1.827,.897,.009);
  }
  for(let i=0;i<count;i++){
    const u=(i+.5)*span/count;
    for(const y of [3.75,8.21,12.67]){
      // Return the stone reveals to the wall, recessing the window inside.
      for(const side of [-1,1]){
        o.ledge(f,stone,u-mid+side*.968,y,.216,3.429,.389,.061);
        o.pane(f,limestone,u-mid+side*.882,y,.039,3.303,.403);
      }
      wall(e,stone,u,y,2.05,3.41,.12,.10);
      wall(e,glass,u,y,1.63,3.03,.09,.19);
      wall(e,stone,u,y,.065,3.07,.06,.25);
      wall(e,stone,u,y-.74,1.63,.07,.055,.25);
      wall(e,stone,u,y-1.7,2.13,.14,.43,.23);
      // Recessed pale roller shades, with different amounts of exposed glass.
      const shade=y<4 ? .08 : [1.93,.29,2.55,1.38,.06][(i+Math.round(y*.45))%5];
      wall(e,0xc5bfaa,u,y+1.52-shade/2,1.62,shade,.04,.3);
      if(shade>.2)wall(e,stone,u,y+1.52-shade,1.62,.052,.051,.317);
    }
  }
  for(let row=0;row<3;row++){
    const u=entry+(row-1)*3.8;
    // The upper openings have partly drawn pale shades in the reference.
    const drop=[4.52,5.10,4.81][row];
    o.ledge(f,limestone,u-mid,14.147-drop/2,2.535,drop,.61,.59);
    o.ledge(f,stone,u-mid,14.141-drop,2.556,.074,.661,.494);
    for(let j=.114;j<drop;j+=.119)
      o.pane(f,profile.color,u-mid,14.147-j,2.517,.023,.617);
    for(const side of [-1,1]){
      o.ledge(f,stone,u-mid+side*1.531,10.506,.317,7.684,.628);
      o.pane(f,limestone,u-mid+side*1.379,10.506,.038,7.644,.645);
    }
    for(const [y,h,steps] of [[3.04,3.56,4],[10.35,7.48,8]]){
      wall(e,stone,u,y,3.33,h+.62,.36,.2);
      wall(e,timber,u,y,2.64,h+.08,.12,.43);
      wall(e,glass,u,y,2.37,h-.12,.09,.48);
      if(h<4){
        for(let cell=0;cell<4;cell++){
          const cy=y-h/2+(cell+.5)*h/4;
          for(const sign of [-1,1]){
            // Wrapping wood rails, paired leaf panels and a narrow brass pull.
            o.pane(f,timber,u-mid+sign*.593,cy,1.161,.819,.59);
            o.pane(f,glass,u-mid+sign*.593,cy,.93,.586,.608);
            o.pane(f,limestone,u-mid+sign*.593,cy+.099,.922,.028,.618);
          }
        }
        for(const sign of [-1,1])o.ledge(f,limestone,u-mid+sign*.08,2.62,.036,.459,.694,.609);
      }
      for(let i=1;i<steps;i++)wall(e,timber,u,y-h/2+i*h/steps,2.45,.10,.09,.535);
      for(const d of [-.65,0,.65])wall(e,timber,u+d,y,.093,h,.085,.54);
    }
  }
  // Later imagery (KartaView 1289942689 and Panoramax 958e96cc)
  // shows the ribbed metal canopy projecting in front of the balcony.
  // Its angled hangers land on the stone piers between the tall windows.
  const steel=0x9c9d99;
  wall(e,stone,entry,5.25,13,.55,2.1,1);
  wall(e,stone,entry,5.92,13,.8,.28,2.02);
  wall(e,stone,entry,6.36,13.22,.15,.41,2.02);
  for(const d of [-6.35,6.35])wall(e,stone,entry+d,5.92,.3,.8,2.1,1);
  wall(e,steel,entry,5.34,14.72,.704,4.64,2.32);
  for(const y of [5.026,5.668])o.ledge(f,stone,entry-mid,y,14.76,.041,4.676,4.614);
  for(let i=-3;i<=3;i++)o.pane(f,limestone,entry-mid+i*1.832,5.34,.032,.61,4.656);
  for(let i=-24;i<=24;i++){
    const a=entry-mid+i*.298;
    o.quad(steel,f(a-.042,4.96,.18),f(a+.042,4.96,.18),f(a+.042,4.96,4.61),f(a-.042,4.96,4.61));
  }
  const hang=(u:number)=>{
    const point=(x:number,y:number,d:number)=>new T.Vector3(...f(entry-mid+x,y,d));
    const from=point(u,5.675,4.45),to=point(u,10.42,.42),delta=to.clone().sub(from);
    const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
    add(steel,new T.CylinderGeometry(.043,.043,delta.length(),7).applyQuaternion(rotation)
      .translate(...from.lerp(to,.5).toArray()));
    o.ledge(f,steel,entry-mid+u,10.42,.199,.56,.472,.01);
  };
  for(const side of [-1,1])for(const u of [1.89,5.69,7.21])hang(side*u);
  for(let i=0;i<7;i++){
    const rise=.177*(7-i);
    wall(e,stone,entry,rise/2,16+i*.7,rise,1.16+i*.62,(1.16+i*.62)/2);
  }
  const centre=Math.min(e.length-3.8,entry+11);
  wall(e,0xc5bfaa,centre,10.5,6,8,.25,.28);
  for(const y of [6.51,9.25,14.49])wall(e,stone,centre,y,6.09,.112,.42,.47);
  for(const side of [-1,1])o.ledge(f,stone,centre-mid+side*3.01,10.5,.113,8.035,.591,.28);
  // Shadow lines across the returns of the stepped landing.
  for(let i=0;i<7;i++){
    const y=.177*(7-i);
    o.pane(f,limestone,entry-mid,y-.087,15.98+i*.70,.042,1.179+i*.62);
  }
  o.finish(add);
  add(stone,limestoneRelief().rotateY(e.yaw).translate(
    e.a[0]+e.ux*centre+e.nx*.42,10.5,e.a[1]+e.uz*centre+e.nz*.42));
}
