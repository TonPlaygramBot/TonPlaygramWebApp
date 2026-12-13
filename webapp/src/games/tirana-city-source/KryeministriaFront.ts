import * as T from 'three';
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
  for(let i=0;i<count;i++){
    const u=(i+.5)*span/count;
    for(const y of [3.75,8.21,12.67]){
      wall(e,stone,u,y,2.05,3.41,.12,.10);
      wall(e,glass,u,y,1.63,3.03,.09,.19);
      wall(e,stone,u,y,.065,3.07,.06,.25);
      wall(e,stone,u,y-.74,1.63,.07,.055,.25);
      wall(e,stone,u,y-1.7,2.13,.14,.43,.23);
      // Recessed pale roller shades, with different amounts of exposed glass.
      const shade=[1.93,.29,2.55,1.38,.06][(i+Math.round(y*.45))%5];
      wall(e,0xc5bfaa,u,y+1.52-shade/2,1.62,shade,.04,.3);
      if(shade>.2)wall(e,stone,u,y+1.52-shade,1.62,.052,.051,.317);
    }
  }
  for(let row=0;row<3;row++){
    const u=entry+(row-1)*3.8;
    for(const [y,h,steps] of [[3.04,3.56,4],[10.35,7.48,8]]){
      wall(e,stone,u,y,3.33,h+.62,.36,.2);
      wall(e,timber,u,y,2.64,h+.08,.12,.43);
      wall(e,glass,u,y,2.37,h-.12,.09,.48);
      for(let i=1;i<steps;i++)wall(e,timber,u,y-h/2+i*h/steps,2.45,.10,.09,.535);
      for(const d of [-.65,0,.65])wall(e,timber,u+d,y,.093,h,.085,.54);
    }
  }
  wall(e,stone,entry,5.25,13,.55,2.1,1);
  wall(e,stone,entry,5.92,13,.8,.28,2.02);
  wall(e,stone,entry,6.36,13.22,.15,.41,2.02);
  for(let i=-3;i<=3;i++)wall(e,profile.color,entry+i*1.8,5.92,.034,.78,.05,2.17);
  for(const d of [-6.35,6.35])wall(e,stone,entry+d,5.92,.3,.8,2.1,1);
  for(let i=0;i<7;i++){
    const rise=.177*(7-i);
    wall(e,stone,entry,rise/2,16+i*.7,rise,1.16+i*.62,(1.16+i*.62)/2);
  }
  const centre=Math.min(e.length-3.8,entry+11);
  wall(e,0xc5bfaa,centre,10.5,6,8,.25,.28);
  for(const y of [6.51,9.25,14.49])wall(e,stone,centre,y,6.09,.112,.42,.47);
  add(stone,limestoneRelief().rotateY(e.yaw).translate(
    e.a[0]+e.ux*centre+e.nx*.42,10.5,e.a[1]+e.uz*centre+e.nz*.42));
}
