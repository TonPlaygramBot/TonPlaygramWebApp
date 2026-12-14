import * as T from 'three';
import {face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';

type Add=(color:number,geometry:T.BufferGeometry)=>void;
const iron=0x363c3a;
export const ROGNER_RED=0xc82b32;

// Original geometric capitals. The two words have separate mountings on
// either side of the rounded corner. The canopy has both on a single rail.
function lettering(word:string,width:number,h:number){
  const shapes:T.Shape[]=[];
  const step=width/word.length;
  for(const [i,ch] of [...word].entries()){
    const v=(x:number,y:number)=>new T.Vector2((i+x*.87+.065)*step-width/2,y*h);
    const poly=(...p:number[])=>new T.Shape(Array.from({length:p.length/2},(_,k)=>v(p[2*k],p[2*k+1])));
    switch(ch){
      case 'R':{
        const r=poly(0,0,0,1,.71,1,.93,.91,1,.74,.95,.55,.8,.44,.65,.4,1,0,.72,0,.36,.42,.21,.42,.21,0);
        r.holes.push(poly(.21,.59,.65,.59,.77,.65,.77,.77,.65,.82,.21,.82));shapes.push(r);break;
      }
      case 'O':
      case 'G':{
        const arc=(r:number,from:number,to:number)=>Array.from({length:21},(_,j)=>{
          const a=from+(to-from)*j/20;
          return v(.5+r*Math.cos(a),.5+r*Math.sin(a));
        });
        if(ch==='O'){
          const o=new T.Shape(arc(.5,0,Math.PI*2));o.holes.push(new T.Path(arc(.308,Math.PI*2,0)));shapes.push(o);
        }else shapes.push(new T.Shape([...arc(.5,.47,Math.PI*2-.49),v(.94,.5),v(.54,.5),v(.54,.34),v(.735,.34),...arc(.309,Math.PI*2-.71,.47)]));
        break;
      }
      case 'N':shapes.push(poly(0,0,0,1,.21,1,.79,.34,.79,1,1,1,1,0,.79,0,.21,.66,.21,0));break;
      case 'H':shapes.push(poly(0,0,0,1,.21,1,.21,.61,.79,.61,.79,1,1,1,1,0,.79,0,.79,.42,.21,.42,.21,0));break;
      case 'T':shapes.push(poly(.39,0,.39,.81,0,.81,0,1,1,1,1,.81,.61,.81,.61,0));break;
      case 'E':shapes.push(poly(0,0,0,1,.96,1,.96,.81,.21,.81,.21,.6,.88,.6,.88,.41,.21,.41,.21,.19,1,.19,1,0));break;
      case 'L':shapes.push(poly(0,0,0,1,.21,1,.21,.19,1,.19,1,0));break;
    }
  }
  return new T.ExtrudeGeometry(shapes,{bevelEnabled:false,steps:1,depth:h*.135});
}

export function rognerRoof(edges:FacadeEdge[],add:Add,height:number){
  // Two long walls flank five short mapped segments of OSM 249185545.
  const left=edges.find(e=>Math.hypot(e.x-182,e.z-718.74)<.05);
  const right=edges.find(e=>Math.hypot(e.x-174.975,e.z-728.01)<.05);
  if(!left||!right)return;
  function sign(e:FacadeEdge,word:string,w:number,x:number){
    const f=face(e);
    add(ROGNER_RED,lettering(word,w,1.06).rotateY(e.yaw).translate(...f(x,height+.24,-.31)));
    add(iron,new T.BoxGeometry(w,.055,.16).rotateY(e.yaw).translate(...f(x,height+.215,-.25)));
    for(const dx of [-.4,0,.4])add(iron,new T.BoxGeometry(.085,.24,.085).rotateY(e.yaw)
      .translate(...f(x+dx*w,height+.12,-.25)));
  }
  sign(left,'ROGNER',6.28,1.30);
  sign(right,'HOTEL',5.16,.06);
}

// OSM 692292410 is a separate roof outline sharing the main door node.
// Use its own outer edge as the sign datum and retain open space beneath it.
export function rognerCanopy(edges:FacadeEdge[],add:Add,height:number){
  const front=edges.find(e=>e.nx<-.95&&e.length>7);
  if(!front)return;
  const f=face(front);
  for(const e of edges)if(e.nx<.95)add(iron,new T.BoxGeometry(e.length,.19,.12)
    .rotateY(e.yaw).translate(e.x,height-.088,e.z));
  for(let i=-2;i<=2;i++)add(iron,new T.BoxGeometry(.074,.1,6.13)
    .rotateY(front.yaw).translate(...f(1.31*i,height-.17,-3.07)));
  for(const sign of [-1,1])for(const d of [-.38,-4.2]){
    add(iron,new T.BoxGeometry(.14,height,.14).rotateY(front.yaw).translate(...f(sign*3.41,height/2,d)));
    add(iron,new T.BoxGeometry(.29,.47,.29).rotateY(front.yaw).translate(...f(sign*3.41,.235,d)));
  }
  add(ROGNER_RED,lettering('ROGNER HOTEL',6.91,.585).rotateY(front.yaw).translate(...f(0,height+.035,-.015)));
  add(iron,new T.BoxGeometry(7,.06,.09).rotateY(front.yaw).translate(...f(0,height+.027,-.02)));
}
