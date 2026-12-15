import * as T from 'three';
import {Exterior,face,type Face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';

// OSM relation 6786176 has the parish wing and the church in one outline.
// The glass arrow folds at the southern nave seam, not the longest edge.
const ivory=0xeee7db,stone=0xb9a48a,bronze=0x66554b,lead=0x2b3138;
const glass=0x345663,blue=0x365794,gold=0xd8a44b;
const hub=[264.58,321.258];

function lancet(o:Exterior,f:Face,side:number){
  const u=(x:number)=>x*side;
  const p=(x:number,y:number,d:number)=>f(u(x),y,d);
  // One half per facet. Dark reveals project past the folded white shell.
  const pane=(x:number,y:number,w:number,h:number,d:number,c:number)=>o.pane(f,c,u(x),y,w,h,d);
  pane(.71,7.05,1.42,5.42,.135,lead);
  for(let i=0;i<4;i++){
    const y=4.42+i*1.33;
    const l=.055,r=1.345,h=1.25;
    pane(.70,y+h/2,r-l,h,.158,i%2?blue:glass);
    // Abstract leads and coloured shards, without sampling the artwork.
    const c=p(.60+.12*Math.cos(i*side+i*2),y+.63+.15*Math.sin(i+side),.163);
    const outline=[
      p(l,y,.163),p(.49,y,.163),p(r,y,.163),p(r,y+h*.61,.163),
      p(r,y+h,.163),p(.72,y+h,.163),p(l,y+h,.163),p(l,y+.23,.163)
    ];
    const tiles=[gold,blue,glass,ivory,blue,glass,gold,blue];
    if(side<0)outline.reverse();
    for(let j=0;j<8;j++)o.triangle(tiles[(j+i*3)%8],outline[j],outline[(j+1)%8],c);
  }
  // The original window has four upper lights and two lower ones.
  const cap=(x:number)=>9.73+3.15*Math.sqrt(Math.max(0,1-(x/2.68)**1.36));
  for(let i=0;i<16;i++){
    const a=i*2.68/16,b=(i+1)*2.68/16;
    const l=side>0?a:b,r=side>0?b:a;
    o.quad(lead,p(l,9.72,.14),p(r,9.72,.14),p(r,cap(r),.14),p(l,cap(l),.14));
    if(i===15)continue;
    const c=i<3?gold:i<7?glass:blue;
    const m=p(l,9.8,.155),n=p(r,9.8,.155),v=p(r,cap(r)-.115,.155),w=p(l,cap(l)-.115,.155);
    o.triangle(c,m,n,v);
    o.triangle(i%4===2?glass:i%3===0?blue:c,v,w,m);
  }
  for(const x of [.025,1.38])pane(x,(9.73+cap(x))/2,.066,cap(x)-9.73,.17,lead);
  for(const [y,w] of [[10.76,2.39],[11.79,1.71]])pane(w/2,y,w,.067,.17,lead);
  // Recessed bronze leaves and pale lintel sit beneath the overhang.
  pane(.87,1.51,1.74,3.02,.045,bronze);
  pane(.68,1.33,1.36,2.64,.06,lead);
  for(let row=0;row<3;row++)pane(.68,.47+row*.842,1.24,.76,.074,bronze);
  o.ledge(f,gold,u(.15),1.33,.055,.7,.14,.075);
  o.ledge(f,ivory,u(.91),3.12,1.82,.22,.25);
  for(const x of [2.05,3.91]){
    pane(x,1.62,.38,3.08,.06,glass);
    pane(x,2.47,.41,.067,.079,bronze);
  }
}

export function stPaulExterior(edges:FacadeEdge[],h:number,add:(color:number,g:T.BufferGeometry)=>void){
  const centre=edges.filter(e=>[e.a,e.b].some(v=>Math.hypot(v[0]-hub[0],v[1]-hub[1])<.03));
  if(centre.length!==2)return false;
  const o=new Exterior();
  for(const e of edges){
    const f=face(e),w=e.length;
    const wing=e.x<239;
    const apse=e.z>317.7&&e.x>254&&e.x<273&&e.nz>.65;
    const front=e.z>313&&e.nz>.87&&!wing;
    o.ledge(f,ivory,0,h-.09,w+.034,.18,.14);
    if(apse){
      o.ledge(f,ivory,0,(h+3.3)/2,w+.04,h-3.3,.092);
      o.ledge(f,bronze,0,3.29,w+.1,.10,.26);
      o.ledge(f,stone,0,3.39,w+.1,.10,.27);
      if(centre.includes(e)){
        const side=e.x>hub[0]?1:-1;
        const frame=face({...e,x:hub[0],z:hub[1]});
        lancet(o,frame,side);
      }else for(const x of [-1.7,0,1.7]){
        o.pane(f,glass,x,1.65,.58,3.25,.035);
        o.pane(f,bronze,x,2.4,.64,.08,.055);
      }
      continue;
    }
    if(w<2.7)continue;
    if(wing){
      // Pale rectory with square punched windows. Its courtyard remains open.
      const n=Math.max(1,Math.round(w/3.25));
      for(let j=0;j<n;j++)for(let k=0;k<4;k++){
        const x=w*((j+.5)/n-.5),y=(k+.53)*h/4;
        o.pane(f,stone,x,y,1.53,1.78,.023);
        o.pane(f,glass,x,y,1.36,1.59,.045);
        o.pane(f,ivory,x,y-.84,1.53,.1,.18);
        o.quad(ivory,f(x-.765,y-.79,.18),f(x+.765,y-.79,.18),f(x+.765,y-.79,0),f(x-.765,y-.79,0));
      }
      continue;
    }
    o.pane(f,ivory,0,h/2,w,h-.1,.025);
    o.pane(f,stone,0,1.62,w,3.24,.05);
    for(let y=.44;y<3.24;y+=.46)o.pane(f,bronze,0,y,w,.024,.058);
    const n=front?2:Math.floor(w/3.8);
    for(let j=0;j<n;j++){
      const x=w*((j+.5)/n-.5);
      o.pane(f,bronze,x,h/2,1.35,h-.2,.075);
      o.pane(f,lead,x,4.58,.82,8.58,.09);
      for(let k=0;k<9;k++){
        o.pane(f,k%3?glass:blue,x,.79+k*.94,.72,.88,.105);
        if(front)o.pane(f,gold,x+(k%2?.17:-.17),.83+k*.94,.09,.54,.118);
      }
    }
  }
  // Join the projecting facets at their crease and add short entrance steps.
  const front=face({x:hub[0],z:hub[1],nx:Math.sin(.18),nz:Math.cos(.18)});
  o.ledge(front,lead,0,8.57,.113,8.56,.20,-.04);
  for(let i=0;i<3;i++)o.ledge(front,stone,0,.05*(3-i),6.8+.32*i,.1*(3-i),.48+i*.35,-.48);
  // The sloping campanile rises from the nave alone, clear of the inner court.
  const yaw=.18,axis={x:261.1,z:301.5,nx:Math.sin(yaw),nz:Math.cos(yaw)},f=face(axis);
  const a=-4.2,b=4.2;
  for(const side of [-1,1]){
    const d=side*1.6,l=a*side,r=b*side;
    o.quad(bronze,f(l,h,d),f(r,h,d),f(r,22-r*.38,d),f(l,22-l*.38,d));
    const g=face({...axis,nx:side*axis.nx,nz:side*axis.nz});
    for(const u of [-2.8,-1.9,-1,1,1.9,2.8]){
      o.pane(g,lead,u,17,.44,5.4,1.63);
      for(let i=0;i<11;i++)o.pane(g,stone,u,14.58+i*.48,.45,.054,1.642);
    }
    const x=b*side,y=22-x*.38;
    o.quad(stone,f(x,h,d),f(x,h,-d),f(x,y,-d),f(x,y,d));
  }
  o.quad(lead,f(a,22-a*.38,1.6),f(b,22-b*.38,1.6),f(b,22-b*.38,-1.6),f(a,22-a*.38,-1.6));
  for(const [y,w,t] of [[23.6,.17,3.35],[24.32,1.97,.17]]){
    add(bronze,new T.BoxGeometry(w,t,.17).rotateY(yaw).translate(...f(0,y,0)));
  }
  o.finish(add);
  return true;
}
