import type {BufferGeometry} from 'three';
import {Exterior, face, type Face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';

// Rruga e Durrësit, way 356918582 v16. Interpreted from city-education.jpg,
// Kristina Millona, 29 September 2018. The chamfer, two projecting balconies
// and plain sashes are visible. Bay spacing and relief are estimates.
export function educationMinistryFront(
  edges:FacadeEdge[], height:number, plaster:number, trim:number, glass:number,
  add:(colour:number,g:BufferGeometry)=>void
) {
  const anchors=[[-573.24,-261.56],[-560.93,-299.06],[-556.15,-301.2],[-528.73,-287.76]];
  if(height!==12 || edges.length!==11 || anchors.some(([x,z],i)=>{
    const a=edges[(9+i)%edges.length].a;
    return Math.hypot(a[0]-x,a[1]-z)>.035;
  }))return;

  const o=new Exterior(), stone=0x8f9590;
  const corner=edges[10], front=face(corner);
  const owned=new Set([edges[9],corner,edges[0]]);
  // Mitre the horizontal courses at the two changes in direction. The same
  // endpoints on both faces keep the soffit closed without doubled end caps.
  function course(e:FacadeEdge,y:number,h:number,depth:number,colour:number){
    const f=face(e), w=e.length/2;
    const miter=(n:FacadeEdge)=>depth*(e.nx*n.nz-e.nz*n.nx)/(1+e.nx*n.nx+e.nz*n.nz);
    const left=e===edges[0]?0:miter(e===corner?edges[0]:corner);
    const right=e===edges[9]?0:miter(e===corner?edges[9]:corner);
    const low=y-h/2, high=y+h/2;
    const a=f(-w-left,low,depth), b=f(w-right,low,depth);
    const c=f(w-right,high,depth), d=f(-w-left,high,depth);
    o.quad(colour,a,b,c,d);
    o.quad(colour,d,c,f(w,high,0),f(-w,high,0));
    o.quad(colour,f(-w,low,0),f(w,low,0),b,a);
  }
  function sash(f:Face,x:number,y:number,w:number,h:number,ground=false){
    // Set the reveals ahead of the plinth joints, with the sash between
    // the frame and the dripped sill. Clear local UVs on every glass pane.
    const d=ground ? .142 : .072;
    o.pane(f,trim,x,y,w+.23,h+.24,d);
    o.pane(f,glass,x,y,w,h,d+.018);
    if(w>.75)o.pane(f,trim,x,y-.23,.059,h-.46,d+.046);
    o.pane(f,trim,x,y+h/2-.46,w,.062,d+.052);
    o.ledge(f,trim,x,y-h/2-.113,w+.31,.126,d+.133,d-.054);
  }
  function arch(f:Face,x:number,y:number,r:number){
    const point=(i:number,radius:number,d:number)=>f(x+radius*Math.cos(i*Math.PI/10),y+radius*Math.sin(i*Math.PI/10),d);
    for(let i=0;i<10;i++){
      o.quad(trim,point(i,r+.14,.23),point(i+1,r+.14,.23),point(i+1,r,.17),point(i,r,.17));
      o.triangle(stone,f(x,y,.106),point(i,r,.106),point(i+1,r,.106));
    }
    o.ledge(f,trim,x,y,2*r+.35,.108,.24,.095);
    o.quad(trim,f(x-.09,y+r-.09,.25),f(x+.09,y+r-.09,.25),
      f(x+.14,y+r+.21,.28),f(x-.14,y+r+.21,.28));
  }
  for(const e of owned){
    course(e,1.84,3.68,.087,stone);
    course(e,3.72,.16,.193,trim);
    course(e,11.612,.16,.28,stone);
    course(e,11.844,.302,.49,trim);
    const f=face(e);
    for(let i=1;i<=9;i++)o.pane(f,trim,0,i*.39,e.length,.022,.104);
    if(e===corner)continue;
    const count=e===edges[9]?9:7, pitch=e.length/count;
    for(let i=0;i<count;i++){
      const x=(i+.5)*pitch-e.length/2;
      const near=e===edges[9]?i:count-1-i;
      sash(f,x,1.998,1.48,2.08,true);
      sash(f,x,5.58,1.445,2.13);
      sash(f,x,9.685,1.46,2.17);
      if(near===0)arch(f,x,6.78,.816);
      else if(near<4){
        o.triangle(trim,f(x-1.046,6.84,.162),f(x+1.046,6.84,.162),f(x,7.43,.162));
        o.ledge(f,trim,x,6.815,2.15,.14,.29,.065);
      }
      // Short iron guards on the first few windows of the street wings.
      if(near<4){
        o.ledge(f,stone,x,4.4,2.34,.17,.65);
        for(const s of [-1,1])o.ledge(f,trim,x+s,4.84,.197,.72,.6,.38);
        for(let j=-4;j<=4;j++)o.pane(f,stone,x+j*.198,4.837,.038,.712,.558);
        o.pane(f,stone,x,5.189,1.843,.055,.562);
      }
    }
  }

  // The lower return is a glazed double opening. No new traversable door,
  // stair or ground collision is introduced by the decorative geometry.
  o.ledge(front,trim,0,1.787,2.58,3.14,.202,.06);
  for(const side of [-1,1]){
    o.pane(front,glass,side*.553,1.794,.76,2.734,.223);
    o.pane(front,trim,side*.553,2.626,.76,.064,.254);
    o.ledge(front,trim,side*1.152,1.818,.229,3.162,.319,.19);
  }
  o.ledge(front,stone,0,.165,2.778,.142,.404,.05);
  o.ledge(front,trim,0,3.45,2.92,.17,.315,.092);
  for(const y of [4.054,8.024]){
    const lower=y<5;
    sash(front,0,y+1.332,1.074,2.46);
    for(const s of [-1,1])sash(front,1.377*s,y+1.354,.457,2.256);
    if(lower)arch(front,0,y+2.67,.657);
    else o.ledge(front,trim,0,y+2.65,3.66,.123,.187,.058);
    const width=corner.length+.56;
    o.ledge(front,stone,0,y-.123,width+.12,.105,1.071,-.47);
    o.ledge(front,trim,0,y,width+.16,.153,1.16,-.49);
    o.ledge(front,plaster,0,y+.45,width,.764,.986,.804);
    // Close the returns against the two receding wings. Carry the
    // coping around both ends rather than leaving exposed side gaps.
    for(const s of [-1,1]){
      const end=s*(width/2-.09);
      o.ledge(front,plaster,end,y+.45,.18,.76,.804,-.43);
      o.ledge(front,trim,end,y+.877,.273,.13,.733,-.46);
    }
    o.ledge(front,trim,0,y+.879,width+.126,.133,1.093,.733);
    for(const n of [-2,-1,0,1,2]){
      const x=n*(width-.434)/4;
      o.ledge(front,trim,x,y+.446,.358,.738,1.043,.942);
      o.ledge(front,stone,x,y-.273,.352,.196,.83,-.37);
      o.ledge(front,trim,x,y-.471,.237,.205,.463,-.37);
    }
  }
  o.finish(add,glass);
  return owned;
}
