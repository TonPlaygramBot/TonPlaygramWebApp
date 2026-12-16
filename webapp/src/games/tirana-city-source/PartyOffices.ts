import type {BufferGeometry} from 'three';
import {Exterior,face,type Face} from './CentralArchitecture';
import type {ReferenceProfile} from './profiles.mjs';
import type {FacadeEdge} from './sourceCore.mjs';

const glass=0x345663,shade=0x28434a,stone=0x878582;

// Retain the world shell as backing for the window reveals. There are no
// source photographs for most returns. Keep them simple and unbranded.
function returns(o:Exterior,e:FacadeEdge,h:number,floors:number,trim:number,skipBase=false){
  if(e.length<3)return;
  const f=face(e),n=Math.max(1,Math.round(e.length/3.45));
  o.ledge(f,trim,0,h-.14,e.length,.22,.13);
  for(let i=skipBase?2:0;i<floors;i++){
    const y=(i+.52)*h/floors;
    for(let j=0;j<n;j++){
      const x=((j+.5)/n-.5)*e.length;
      o.pane(f,trim,x,y,1.69,1.94,.025);
      o.pane(f,glass,x,y,1.47,1.78,.046);
      o.pane(f,trim,x,y,.065,1.78,.067);
      o.ledge(f,stone,x,y-.94,1.8,.12,.164);
    }
  }
}

// Three folded surfaces under overlapping diamond-shaped ivy leaves. The
// lower and upper endpoints of adjacent courses are deliberately shared.
function ivy(o:Exterior,f:Face,x:number){
  const green=0x365433;
  const point=(i:number,j:number)=>{
    const width=.28+.072*Math.sin(i*5.77+x);
    const out=j===0||j===3?.08:.375+.09*Math.sin(i*1.81+j+x);
    return f(x+(j<2?-1:1)*width*(j===0||j===3?1:.82),i*.445,out);
  };
  for(let i=0;i<15;i++){
    for(let j=0;j<3;j++)
      o.quad(green,point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j));
    for(let j=0;j<6;j++){
      const t=i*8.95+j*4.258+x;
      const u=x+.316*Math.sin(t),y=(i+.5)*.445+.11*Math.sin(2*t);
      const d=.46+.064*Math.cos(3*t);
      const col=Math.sin(t*8)>.1?0x69824b:green;
      o.quad(col,f(u-.139,y,d),f(u+.057*Math.sin(t),y-.196,d+.076),
        f(u+.156,y+.045,d),f(u-.067,y+.17,d-.095));
    }
  }
}

// The front wall is split at two footway nodes. A single datum along
// all three segments keeps the entrance, canopy and mullions continuous.
function austria(o:Exterior,edges:FacadeEdge[],h:number,trim:number){
  const front=edges.filter(e=>e.nz<-.94&&e.z<35);
  if(front.length!==3)return false;
  const ends=front.flatMap(e=>[e.a,e.b]).sort((a,b)=>a[0]-b[0]);
  const [x0,z0]=ends[0],[x1,z1]=ends[ends.length-1];
  const w=Math.hypot(x1-x0,z1-z0);
  const f=face({x:(x0+x1)/2,z:(z0+z1)/2,nx:(z1-z0)/w,nz:(x0-x1)/w});
  for(const e of edges)if(!front.includes(e))returns(o,e,h,5,trim,e.nx>.95&&e.z>40&&e.z<46);
  const violet=0x5f3a72;
  // A compact glazed entry and a separate white canopy with sloping top.
  o.pane(f,glass,0,3.19,w,6.34,.059);
  o.pane(f,violet,0,4.86,w-.15,2.95,.075);
  for(let i=0;i<=10;i++){
    const x=(i/10-.5)*(w-.07);
    o.pane(f,trim,x,3.17,.041,6.26,.095);
  }
  for(let i=1;i<=11;i++)o.pane(f,i>6?violet:trim,0,i*.536,w,.039,.112);
  o.pane(f,shade,0,1.33,3.82,2.66,.126);
  for(const i of [-2,-1,0,1,2])o.pane(f,trim,i*.93,1.32,.066,2.63,.154);
  for(const side of [-1,1])o.ledge(f,trim,side*.13,1.17,.048,.63,.237,.135);
  o.ledge(f,trim,0,2.86,6.96,.19,2.27,.06);
  o.quad(trim,f(-3.48,2.955,2.27),f(3.48,2.955,2.27),f(2.79,3.23,.17),f(-2.79,3.23,.17));
  for(const side of [-1,1]){
    const a=f(side*3.48,2.955,2.27),b=f(side*3.48,2.955,.17),c=f(side*2.79,3.23,.17);
    o.triangle(trim,a,side>0?b:c,side>0?c:b);
    ivy(o,f,side*(w/2-.39));
  }
  o.ledge(f,stone,0,6.42,w,.18,.23);
  for(let i=2;i<5;i++){
    const y=(i+.53)*h/5;
    for(let j=-1;j<=1;j++){
      const x=j*w/3;
      o.pane(f,stone,x,y,2.16,1.98,.037);
      o.pane(f,glass,x,y,1.98,1.81,.061);
      o.pane(f,trim,x,y,.056,1.82,.094);
      o.ledge(f,trim,x,y-1,2.27,.116,.19);
    }
  }
  o.ledge(f,trim,0,h-.14,w,.22,.15);
  return true;
}

// The inset mark is built from two curved strips and a straight stem.
// The large temporary printed banners in some photos are omitted.
function blueInset(o:Exterior,f:Face,x:number,y:number,r:number,trim:number){
  const blue=0x20437e;
  o.pane(f,blue,x,y,2.63*r,2.63*r,.307);
  for(const radius of [r,r*.55]){
    const point=(i:number,scale:number)=>{
      const angle=-Math.PI*.5+i*Math.PI*1.38/24;
      return f(x+scale*Math.cos(angle),y+scale*Math.sin(angle),.34);
    };
    for(let i=0;i<24;i++)
      o.quad(trim,point(i,radius),point(i+1,radius),point(i+1,radius-.31*r),point(i,radius-.31*r));
  }
  o.pane(f,trim,x-.13*r,y-.41*r,.29*r,1.18*r,.343);
  for(let i=-18;i<=18;i++)o.pane(f,blue,x+i*r*.072,y,.016*r,2.6*r,.36);
}

function zhanDark(o:Exterior,edges:FacadeEdge[],h:number,trim:number){
  const front=edges.find(e=>e.nz>.9&&e.length>40);
  if(!front)return false;
  for(const e of edges)if(e!==front)returns(o,e,h,3,trim);
  const f=face(front),w=front.length;
  const level=3.41,top=h-.48;
  // Ribbed masonry plinth and a pale stone frame around each opening.
  for(let i=1;i<22;i++)o.pane(f,0x87473d,0,.24+i*.14,w,.017,.011);
  o.ledge(f,stone,0,.32,w,.63,.18);
  for(let j=-5;j<=5;j++){
    const width=j===0?3.17:1.42,x=j*3.54;
    o.pane(f,trim,x,1.85,width,2.34,.046);
    o.pane(f,shade,x,1.81,width-.23,2.16,.088);
    if(j===0){
      for(let i=-1;i<=1;i++)o.pane(f,trim,x+i*.73,1.81,.055,2.16,.125);
    } else o.pane(f,trim,x,2.56,width-.23,.065,.114);
  }
  for(let i=0;i<6;i++)o.ledge(f,i%2?stone:0x636363,0,.058+i*.116,12.42,.116,2.14-i*.294);
  // Tall, deeply divided bays on both sides of the blue centre panel.
  const span=w-3.12,bays=31,pitch=span/bays,mid=(level+top)/2;
  o.ledge(f,trim,0,level,span+.25,.22,.85);
  o.ledge(f,trim,0,top,span+.25,.22,.85);
  o.ledge(f,trim,0,h-.098,w,.16,.194);
  const panel=pitch*5;
  for(const side of [-1,1]){
    const run=(span-panel)/2;
    const x=side*(panel+run)/2;
    o.pane(f,glass,x,mid,run,top-level,.075);
    o.pane(f,trim,x,mid-.71,run,.091,.143);
    for(let k=0;k<3;k++)o.ledge(f,trim,x,top-.84-k*.48,run,.062,.56);
    for(let j=0;j<=13;j++){
      const u=side*(panel/2+j*pitch);
      o.ledge(f,trim,u,mid,.145,top-level,.755);
    }
  }
  o.pane(f,trim,0,mid,panel,top-level,.14);
  blueInset(o,f,0,mid,(top-level-.24)/2.63,trim);
  return true;
}

export function partyOfficeDetails(p:ReferenceProfile,edges:FacadeEdge[],height:number,
  add:(color:number,g:BufferGeometry)=>void){
  if(p.style!=='austria-office'&&p.style!=='zhan-dark-office')return false;
  const o=new Exterior();
  if(!(p.style==='austria-office'?austria:zhanDark)(o,edges,height,p.trim))return false;
  o.finish(add);
  return true;
}
