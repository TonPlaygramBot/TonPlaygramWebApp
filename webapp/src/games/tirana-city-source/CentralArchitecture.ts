import * as T from 'three';
import type {FacadeEdge} from './sourceCore.mjs';
import type {ReferenceProfile} from './profiles.mjs';

type Point=[number,number,number];
export type Face=(u:number,y:number,out:number)=>Point;
type Add=(color:number,geometry:T.BufferGeometry)=>void;
const tau=Math.PI*2;
const glass=0x345663,sky=0x435c68,dark=0x28434a,bronze=0x97754e;

// Local +u always reads left to right from outside, on either ring winding.
export function face({x,z,nx,nz}:Pick<FacadeEdge,'x'|'z'|'nx'|'nz'>):Face {
  return (u,y,d)=>[x+nz*u+nx*d,y,z-nx*u+nz*d];
}

/** One flat-shaded stream per colour. Emit the visible faces of a ribbon
 * instead of building hundreds of transient box geometries per storey. */
export class Exterior {
  private readonly byColour=new Map<number,number[]>();
  triangle(c:number,a:Point,b:Point,d:Point){
    let p=this.byColour.get(c);
    if(!p)this.byColour.set(c,p=[]);
    p.push(...a,...b,...d);
  }
  quad(c:number,a:Point,b:Point,d:Point,e:Point){
    this.triangle(c,a,b,d);this.triangle(c,d,e,a);
  }
  pane(f:Face,c:number,x:number,y:number,w:number,h:number,d:number){
    if(w<=0||h<=0)return;
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2;
    this.quad(c,f(l,b,d),f(r,b,d),f(r,t,d),f(l,t,d));
  }
  ledge(f:Face,c:number,x:number,y:number,w:number,h:number,out:number,back=0){
    const a=x-w/2,b=x+w/2,t=y+h/2,k=y-h/2;
    this.pane(f,c,x,y,w,h,out);
    this.quad(c,f(a,t,out),f(b,t,out),f(b,t,back),f(a,t,back));
    this.quad(c,f(a,k,back),f(b,k,back),f(b,k,out),f(a,k,out));
    this.quad(c,f(a,k,back),f(a,k,out),f(a,t,out),f(a,t,back));
    this.quad(c,f(b,k,out),f(b,k,back),f(b,t,back),f(b,t,out));
  }
  arch(f:Face,c:number,r:number,base:number,spring:number,out:number,n=12){
    this.pane(f,c,0,(spring+base)/2,2*r,spring-base,out);
    const edge=(i:number)=>f(Math.cos(Math.PI*i/n)*r,spring+Math.sin(Math.PI*i/n)*r,out);
    for(let i=0;i<n;i++)this.triangle(c,f(0,spring,out),edge(i),edge(i+1));
  }
  finish(add:Add){
    for(const [c,points] of this.byColour){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(points,3));
      // The host also merges extrusions, which have UVs.
      g.setAttribute('uv',new T.BufferAttribute(new Float32Array(points.length/3*2),2));
      g.computeVertexNormals();
      add(c,g);
    }
  }
}

// At the 7 Xhuxhat garden, the long, single-level pavilion ends in
// charcoal mullions below a folded yellow metal fascia.
function gardenPavilion(o:Exterior,edges:FacadeEdge[],height:number){
  const brass=0xe7ad27;
  for(const e of edges){
    const f=face(e),w=e.length,panes=Math.max(1,Math.round(w/1.88));
    o.ledge(f,dark,0,.145,w,.29,.076);
    o.ledge(f,dark,0,height-.91,w+.18,.10,.12);
    for(let i=0;i<panes;i++){
      const u=w*((i+.5)/panes-.5),pitch=w/panes;
      o.pane(f,i%3?glass:sky,u,(height-.60)/2,pitch-.087,height-1.16,.04);
      o.pane(f,dark,u,2.26,pitch-.08,.065,.063);
    }
    o.ledge(f,brass,0,height-.425,w+.32,.85,.16);
    for(let i=1;i<panes;i++)o.pane(f,0xb88118,w*(i/panes-.5),height-.425,.021,.844,.165);
  }
}

// Downtown One, way 1255594721. Relief depths are an interpretation of the
// street-facing cluster. Keep the shop level and the narrow end walls clear.
// Rows read from the top of the cluster down, looking from across the Lana.
const towerRelief = [
  '....1.........',
  '....2..1......',
  '...12..2......',
  '...1.12.112...',
  '....11..22....',
  '...2.21.1.....',
  '......121.2...',
  '.....11.2.....',
  '....1..11.2...',
  '....21...11...',
  '...1..2.1.....',
  '...111.12..1..',
  '......1..1....',
  '....122.11....',
  '..1..1121..2..',
  '...11..112....',
  '....2.22.1....',
  '..1....11.11..',
  '...11.2.122...',
  '....1..1.2....',
  '.....2..11....',
  '.....11.1.....',
  '......11......',
  '......1.......',
  '.......1......',
];

function downtown(o:Exterior,edges:FacadeEdge[],height:number,stone:number) {
  const lobby=5.1, step=(height-lobby)/36;
  for(const e of edges) {
    const f=face(e),wide=e.length>40,front=e.nz<0;
    const count=wide?14:12, pitch=e.length/count;
    const pier=wide?.81:1.17, window=pitch-pier;
    const mid=(j:number)=>(j+.5)*pitch-e.length/2;
    // A continuous, recessed glazing plane per bay, with a pair of lights
    // behind one reveal on the broad faces. The returns shade the windows
    // without 37 independent solid boxes per column.
    for(let j=0;j<count;j++) {
      const u=mid(j), tint=j%4===1?sky:glass;
      o.pane(f,tint,u,(height+lobby)/2,pitch,height-lobby,.045);
      if(wide)o.pane(f,dark,u,(height+lobby)/2,.072,height-lobby,.078);
      o.pane(f,dark,u,lobby/2,pitch,lobby,.045);
      for(const side of [-1,1])o.pane(f,tint,u+side*window/4,1.73,window/2-.065,3.16,.073);
      o.pane(f,glass,u,3.91,window,1.02,.072);
      o.pane(f,stone,u,3.36,window,.062,.122);
    }
    for(let j=0;j<=count;j++) {
      const w=j===0||j===count?pier/2:pier;
      const u=j===0?w/2-e.length/2:j===count?(e.length-w)/2:mid(j)-pitch/2;
      o.ledge(f,stone,u,height/2,w,height,.29,.038);
    }
    for(let i=0;i<=36;i++) {
      const y=lobby+i*step,band=i===36?.64:.84;
      o.ledge(f,stone,0,i===36?y-band/2:y,e.length,band,.301,.08);
    }
    if(!wide)continue;
    // Projecting living spaces sit above the pedestrian realm. The return
    // elevation is less prominent and retains a shallower relief.
    for(let r=0;r<towerRelief.length;r++) {
      const row=towerRelief[r],y=lobby+(29.5-r)*step;
      for(let j=0;j<count;j++) {
        const depth=Number(row[front?j:count-j-1]);
        if(!depth)continue;
        const u=mid(j),out=.3+depth*(front?1.68:.68);
        o.ledge(f,stone,u,y,pitch-.02,step-.02,out,.29);
        o.pane(f,dark,u,y,window+.08,step-.76,out+.012);
        for(const side of [-1,1])o.pane(f,sky,u+side*window/4,y,window/2-.06,step-.91,out+.032);
      }
    }
  }
}

// The curved parapet wraps narrow edges on the western half of way
// 535208028. Meet adjacent offset lines at their common mitre instead of
// leaving gaps between individual, straight eaves above each window.
function galleryArc(e:FacadeEdge) {
  return e.x<326 && e.nx<0 && e.length<4;
}
function bentSlab(o:Exterior,edges:FacadeEdge[],index:number,y:number,h:number,depth:number,trim:number) {
  const e=edges[index],l=-e.length/2,r=-l,b=y-h/2,t=y+h/2;
  const f=face(e), previous=edges[(index+edges.length-1)%edges.length], next=edges[(index+1)%edges.length];
  const shift=(n:FacadeEdge)=>galleryArc(n)?depth*(n.nx*e.nz-n.nz*e.nx)/(1+n.nx*e.nx+n.nz*e.nz):0;
  const a=l+shift(previous),c=r+shift(next);
  o.quad(trim,f(a,b,depth),f(c,b,depth),f(c,t,depth),f(a,t,depth));
  o.quad(trim,f(a,t,depth),f(c,t,depth),f(r,t,0),f(l,t,0));
  o.quad(trim,f(l,b,0),f(r,b,0),f(c,b,depth),f(a,b,depth));
  if(!galleryArc(previous))o.quad(trim,f(l,b,0),f(a,b,depth),f(a,t,depth),f(l,t,0));
  if(!galleryArc(next))o.quad(trim,f(c,b,depth),f(r,b,0),f(r,t,0),f(c,t,depth));
}

// The western arc consists of many consecutive segments narrower than a
// normal window. Continue the same floor datums around every one of them.
function gallery(o:Exterior,edges:FacadeEdge[],height:number,trim:number){
  const clay=0xa85740;
  for(const [index,e] of edges.entries()){
    const f=face(e),w=e.length;
    const curve=galleryArc(e);
    const wing=e.nz<-.9 && w>14 && w<16;
    const entry=Math.hypot(e.x-341.61,e.z-398.16)<.12;
    const bays=curve?1:Math.max(1,Math.round(w/2.48));
    const pitch=w/bays;
    o.pane(f,dark,0,2.29,w,4.3,.042);
    if(curve){
      bentSlab(o,edges,index,4.52,.36,.36,trim);
      bentSlab(o,edges,index,height-.18,.45,1.86,trim);
    }else{
      o.ledge(f,trim,0,4.52,w+.04,.36,.36);
      o.ledge(f,trim,0,height-.18,w+.09,.45,.49);
    }
    // A setback at the gallery panel keeps its wall-mounted artwork clear.
    const low=wing?8.05:4.8;
    const floors=wing?13:Math.max(1,Math.round((height-low)/3.25));
    const step=(height-low)/floors;
    if(curve){
      o.pane(f,e.nz<-.32?sky:glass,0,(height+low)/2,w+.028,height-low,.08);
      for(let i=0;i<floors;i++){
        const y=low+i*step;
        o.pane(f,dark,0,y+.42,w+.08,.84,.114);
        o.pane(f,trim,0,y+.45,w+.1,.65,.148);
      }
      o.pane(f,trim,w/2-.025,height/2,.104,height-.38,.189);
    }else if(wing){
      // Two terracotta wings overlook Bajram Curri. The dark podium sits
      // behind the existing gallery panel. Only upper storeys project.
      o.pane(f,dark,0,6.38,w,3.35,.066);
      o.pane(f,glass,0,6.38,w-.91,2.68,.089);
      const span=w-1.24;
      for(let j=1;j<6;j++)o.pane(f,trim,(j/6-.5)*span,6.38,.075,2.68,.113);
      o.pane(f,clay,0,(height+low)/2,w,height-low,.04);
      o.pane(f,glass,0,(height+low)/2,span,height-low-.22,.062);
      for(let j=1;j<8;j++)o.pane(f,trim,(j/8-.5)*span,(height+low)/2,.074,height-low,.094);
      for(let i=0;i<floors;i++){
        const y=low+i*step;
        o.ledge(f,trim,0,y+.14,span,.28,1.32,.055);
        o.pane(f,dark,0,y+.67,span-.16,.76,1.26);
        o.pane(f,trim,0,y+1.12,span-.12,.066,1.28);
      }
    }else if(w>1.36){
      for(let i=0;i<floors;i++){
        const y=low+i*step;
        o.pane(f,i%3===2?sky:glass,0,y+step*.57,w-.18,step*.74,.056);
        o.pane(f,clay,0,y+.34,w,.65,.08);
        o.pane(f,trim,0,y+.688,w,.058,.1);
      }
      for(let i=1;i<bays;i++){
        const u=i*pitch-w/2;
        const broad=i%3===0&&w>9;
        o.pane(f,broad?clay:trim,u,(height+low)/2,broad?.4:.065,height-low,.135);
      }
    }
    if(w<1)continue;
    for(let j=0;j<bays;j++){
      const u=(j+.5)*pitch-w/2;
      o.pane(f,glass,u,2.04,pitch-.16,3.6,.1);
      o.pane(f,trim,u,3.23,pitch,.085,.133);
      if(entry && (j===bays/2||j===bays/2-1)){
        o.pane(f,dark,u,1.64,pitch-.28,3.07,.15);
        for(const sign of [-1,1])o.pane(f,trim,u+sign*.11,1.31,.055,.85,.19);
      }
    }
    if(entry){
      o.ledge(f,trim,0,4.86,12.3,.27,1.78);
      o.ledge(f,dark,0,4.69,12.12,.09,1.72);
      for(let i=-3;i<=3;i++)o.ledge(f,trim,i*1.88,4.57,.084,.19,1.69);
    }
  }
}

function cathedral(o:Exterior,edges:FacadeEdge[],p:ReferenceProfile,height:number,add:Add){
  const xs=edges.map(e=>e.a[0]),zs=edges.map(e=>e.a[1]);
  const w=Math.max(...xs)-Math.min(...xs),d=Math.max(...zs)-Math.min(...zs);
  const x=Math.min(...xs)+w/2,z=Math.min(...zs)+d/2;
  const r=Math.min(w,d)*.36,h=p.shellHeight??18;
  const slate=0x566976,brick=0x945e4d;
  const band=(colour:number,y:number,radius:number,depth:number)=>
    add(colour,new T.CylinderGeometry(radius,radius,depth,48).translate(x,y,z));
  band(p.trim,h+3,r,6);
  band(bronze,h+.29,r+.14,.29);
  band(p.trim,h+5.65,r+.62,.66);
  band(slate,h+6,r+.45,.13);
  add(slate,new T.SphereGeometry(r,48,10,0,tau,0,Math.PI/2)
    .scale(1,(height-h-6)/r,1).translate(x,h+6,z));
  add(bronze,new T.BoxGeometry(.18,2.22,.18).translate(x,height+1,z));
  add(bronze,new T.BoxGeometry(.18,.18,1.53).translate(x,height+1.35,z));
  for(let i=0;i<32;i++){
    const a=i*tau/32,nx=Math.cos(a),nz=Math.sin(a);
    const f=face({x:x+nx*r,z:z+nz*r,nx,nz});
    o.arch(f,glass,.84,h+1,h+4,.055,8);
    o.pane(f,bronze,0,h+2.9,.08,3.83,.097);
    o.ledge(f,p.trim,0,h+.85,2.14,.19,.28);
  }
  for(const e of edges){
    const f=face(e);
    o.ledge(f,p.trim,0,h-.2,e.length+.06,.38,.28);
    o.pane(f,brick,0,12.37,e.length+.06,.39,.068);
    o.ledge(f,p.trim,0,1.19,e.length+.12,.42,.29);
    // Leave the west opening free for the main portal facing the steps.
    if(e.length<2.25||e.x< -139.7)continue;
    const radius=Math.min(1.22,e.length*.31);
    o.arch(f,brick,radius+.19,1.47,13.45,.107);
    o.arch(f,glass,radius,1.49,13.45,.127);
    o.pane(f,bronze,0,7.85,.064,12.7,.156);
    for(const y of [4,8,12])o.pane(f,bronze,0,y,2*radius,.13,.157);
  }
  const west=edges.reduce((a,b)=>a.x<b.x?a:b);
  const f=face(west);
  // A broad layered arch across the narrow segments of the curved west wall.
  o.ledge(f,p.trim,0,8.55,12.55,17.1,.26,-1.9);
  o.arch(f,bronze,5.55,.21,10.22,.298,24);
  o.arch(f,glass,5.23,.23,10.22,.32,24);
  o.arch(f,p.color,4.12,.23,8.61,.36,24);
  for(let i=-4;i<=4;i++){
    const u=1.12*i,top=10.22+Math.sqrt(5.23**2-u*u);
    o.pane(f,bronze,u,(top+.25)/2,.058,top-.25,.34);
  }
  o.arch(f,bronze,1.62,.23,3.34,.375);
  for(const side of [-1,1]){
    o.pane(f,dark,side*.77,1.83,1.47,3.11,.404);
    o.pane(f,bronze,side*.15,1.52,.075,.83,.42);
  }
  o.pane(f,bronze,0,8.49,.21,4.26,.4);
  o.pane(f,bronze,0,9.13,2.77,.21,.401);
  o.ledge(f,p.trim,0,.15,10,.3,.89);
}

// Sweep a pale concrete band along the outline rather than bridging the
// concave walls with a straight beam. Shared corner normals seal the joints.
function terraceRibbon(o:Exterior,bays:FacadeEdge[],colour:number){
  if(bays.length<3)return;
  for(let i=1;i<bays.length;i++){
    const a=bays[i-1].b,b=bays[i].a;
    if(Math.hypot(a[0]-b[0],a[1]-b[1])>.05)return;
  }
  const total=bays.reduce((sum,e)=>sum+e.length,0);
  let run=0;
  for(let i=0;i<bays.length;i++){
    const e=bays[i],prev=bays[i-1]??e,next=bays[i+1]??e;
    const reverse=e.ux*e.nz-e.uz*e.nx<0;
    const pt=(t:number,y:number,d:number):Point=>{
      const arc=Math.sin(Math.PI*Math.min(1,(run+t*e.length)/total));
      const depth=.23+.38*arc+d;
      return [e.a[0]+e.ux*t*e.length+depth*(e.nx+prev.nx*(1-t)+next.nx*t)*.5,
        .075+8.16*arc**.56+y,
        e.a[1]+e.uz*t*e.length+depth*(e.nz+prev.nz*(1-t)+next.nz*t)*.5];
    };
    const n=Math.ceil(e.length/1.35);
    for(let j=0;j<n;j++){
      const a=reverse?(j+1)/n:j/n,b=reverse?j/n:(j+1)/n;
      o.quad(colour,pt(a,0,0),pt(b,0,0),pt(b,.93,0),pt(a,.93,0));
      o.quad(colour,pt(a,.93,0),pt(b,.93,0),pt(b,.93,-.21),pt(a,.93,-.21));
      o.quad(colour,pt(a,0,-.21),pt(b,0,-.21),pt(b,0,0),pt(a,0,0));
    }
    run+=e.length;
  }
}

// A curved ribbon and a scalloped awning follow the mapped fountain-facing
// edges. All of the fabric stays above the walking surface.
function taiwan(o:Exterior,edges:FacadeEdge[],height:number,trim:number,add:Add){
  let x=0,z=0;
  for(const e of edges){
    x+=e.a[0]/edges.length;z+=e.a[1]/edges.length;
    const f=face(e),w=e.length,n=Math.max(1,Math.round(w/2.2));
    const front=e.nz>.72 || (e.nx>.72 && e.z>294);
    o.pane(f,glass,0,height/2,w+.012,height-.13,.046);
    for(let i=0;i<n;i++)o.pane(f,trim,w*(i/n-.5)+.055,height/2,.117,height-.03,.119);
    for (const y of [.23,3.75,6.8,height-.23]){
      o.ledge(f,trim,0,y,w+.095,.43,.39);
    }
    if(!front)continue;
    o.ledge(f,dark,0,4.17,w+.11,.18,.35);
    o.ledge(f,trim,0,6.4,w+.1,.12,.63);
    for(let i=0;i<n*3;i++)
      o.pane(f,trim,w*((i+.5)/(n*3)-.5),6,.045,.76,.49);
    for(let j=0;j<n;j++){
      const a=w*(j/n-.5),b=a+w/n,m=(a+b)/2;
      const left=f(a,3.76,1.51),right=f(b,3.76,1.51),peak=f(m,4.21,1.51);
      o.triangle(trim,left,right,peak);
      o.quad(trim,left,peak,f(m,4.28,.08),f(a,4.28,.08));
      o.quad(trim,peak,right,f(b,4.28,.08),f(m,4.28,.08));
      o.quad(dark,f(a,4.25,.08),f(b,4.25,.08),right,left);
    }
  }
  terraceRibbon(o,edges.filter(e=>e.nz>.72&&e.z>332&&e.x> -109),trim);
  terraceRibbon(o,edges.filter(e=>e.nx>.7&&e.z>293&&e.z<325),trim);
  // The former triangle wireframe drew diagonals through every pane.
  // Use actual aluminium hoops and ribs around a faceted glass cupola.
  const radius=4.4;
  add(sky,new T.SphereGeometry(radius,16,6,0,tau,0,Math.PI/2).translate(x,height,z));
  for(let j=0;j<6;j++){
    const low=j*Math.PI/12,high=(j+1)*Math.PI/12;
    const pt=(a:number,el:number):Point=>[x+Math.cos(a)*4.46*Math.cos(el),height+4.46*Math.sin(el),z+Math.sin(a)*4.46*Math.cos(el)];
    for(let i=0;i<16;i++){
      const a=tau*i/16,b=tau*(i+1)/16;
      o.quad(trim,pt(a,low),pt(a,low+.022),pt(b,low+.022),pt(b,low));
      if(j<5)o.quad(trim,pt(a,low),pt(a,high),pt(a+.023,high),pt(a+.023,low));
      else o.triangle(trim,pt(a,low),pt(a,high),pt(a+.023,low));
    }
  }
}
export function centralArchitecture(p:ReferenceProfile,edges:FacadeEdge[],height:number,add:Add){
  if (!['orthodox','taivani','etc','downtown-one','xhuxhat-pavilion'].includes(p.style) || edges.length<3) return false;
  const o=new Exterior();
  if(p.style==='orthodox')cathedral(o,edges,p,height,add);
  else if(p.style==='taivani')taiwan(o,edges,height,p.trim,add);
  else if(p.style==='downtown-one')downtown(o,edges,height,p.color);
  else if(p.style==='xhuxhat-pavilion')gardenPavilion(o,edges,height);
  else gallery(o,edges,height,p.trim);
  o.finish(add);
  return true;
}
