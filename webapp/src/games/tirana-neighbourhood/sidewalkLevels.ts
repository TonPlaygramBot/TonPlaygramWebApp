// This layer only lifts an existing cleared pavement. No change to the
// network, physics or bridge geometry. Heights are local to CityRelief.
import * as T from 'three';
import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';
import type {Decal} from '../tirana-street-detail/roadDetailCore.mjs';
import {SIDEWALK_HEIGHT} from '../tiranastreets/shared/streetLayout.mjs';

export const ROAD_LEVEL=.09, PATH_LEVEL=.075, LIP_LEVEL=.115, CURB_STYLE=31;
const RUN=.95, BIN=32;
type Crossing={x:number;z:number;dx:number;dz:number;length:number;half:number};
type Projection={x:number;z:number;bias:number};
type Frame={profile:number;left:boolean;right:boolean};

export function attachedSide(frame:Frame|undefined, right:boolean|undefined){
  return !!frame && frame.profile===1 && right!==undefined && (right ? frame.right : frame.left);
}

// Distance to the nearest end or centre of an actual crossing, in metres.
// Height changes are evaluated at clipped vertices, never at a cell origin.
function distance(c:Crossing,x:number,z:number) {
  const u=x-c.x,v=z-c.z;
  const along=Math.max(0,Math.abs(u*c.dx+v*c.dz)-c.length);
  const across=Math.max(0,Math.abs(v*c.dx-u*c.dz)-c.half);
  return Math.sqrt(along*along+across*across);
}

export class CrossingSlopes {
  private bins=new Map<number,Crossing[]>();
  constructor(roads:readonly Road[],paint:readonly Decal[]){
    const add=(c:Crossing)=>{
      const dx=Math.abs(c.dx*c.length)+c.half+RUN, dz=Math.abs(c.dz*c.length)+c.half+RUN;
      for(let i=Math.floor((c.x-dx)/BIN);i<=Math.floor((c.x+dx)/BIN);i++)
        for(let j=Math.floor((c.z-dz)/BIN);j<=Math.floor((c.z+dz)/BIN);j++){
          const key=i*65536+j,bin=this.bins.get(key);
          if(bin)bin.push(c);else this.bins.set(key,[c]);
        }
    };
    for(const r of roads){
      if(!r.walk||r.bridge||r.tunnel||r.tags?.footway!=='crossing'||Number(r.layer??r.tags.layer??0)!==0)continue;
      const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz);
      if(!(length>.05&&r.w>0))continue;
      add({x:(r.a[0]+r.b[0])/2,z:(r.a[1]+r.b[1])/2,dx:dx/length,dz:dz/length,
        length:length/2+.25,half:Math.min(2.5,r.w/2)});
    }
    // Signal crossing beds already encode the setback from the stop line.
    // The four retained central zebra ways have bars, but no walking ways
    // in the older snapshot. Join only the bars with the same source way.
    const bars=new Map<string,Decal[]>(),nodes=new Set<string|number>();
    for(const p of paint){
      if((p.kind==='node-zebra'||p.kind==='marked-walk')&&p.reserved&&p.node!=null&&!nodes.has(p.node)){
        // Use the same kerb-to-kerb rectangle for both lips, even where
        // the transition crosses a pavement cell boundary.
        nodes.add(p.node);if(p.reserved.kerb!=='raised')add(p.reserved);
      }else if(p.kind==='crossing-bed'){
        add({x:p.x,z:p.z,dx:Math.cos(p.yaw),dz:-Math.sin(p.yaw),length:p.w/2+.6,half:p.d/2});
      }else if(p.kind==='mapped-zebra'&&p.evidence){
        const list=bars.get(p.evidence);
        if(list)list.push(p);else bars.set(p.evidence,[p]);
      }
    }
    for(const list of bars.values()){
      const a=list[0],b=list[list.length-1];
      add({x:(a.x+b.x)/2,z:(a.z+b.z)/2,dx:Math.cos(a.yaw),dz:-Math.sin(a.yaw),
        length:Math.hypot(a.x-b.x,a.z-b.z)/2+1.5,half:a.d/2});
    }
  }
  candidates(box:T.Box3) {
    const {min,max}=box,found=new Set<Crossing>();
    for(let i=Math.floor(min.x/BIN);i<=Math.floor(max.x/BIN);i++)
      for(let j=Math.floor(min.z/BIN);j<=Math.floor(max.z/BIN);j++){
        const bin=this.bins.get(i*65536+j);
        if(bin)for(const c of bin){
          const dx=Math.max(0,min.x-c.x,c.x-max.x),dz=Math.max(0,min.z-c.z,c.z-max.z);
          if(dx<=Math.abs(c.dx*c.length)+c.half+RUN && dz<=Math.abs(c.dz*c.length)+c.half+RUN)found.add(c);
        }
      }
    return [...found];
  }
}

type Point=[number,number,number];
// Retain the exposed height above the local road bed when the ramp
// refines a triangle. World Y also includes relief and is not a height.
type LipPoint=[number,number,number,number];
const FULL_FACE=SIDEWALK_HEIGHT-ROAD_LEVEL;
function rampGeometry(geo:T.BufferGeometry,ramps:Crossing[],repeat:number){
  const p=geo.getAttribute('position'),positions:number[]=[],uv:number[]=[],heights:number[]=[];
  const point=(i:number):Point=>[p.getX(i),p.getY(i),p.getZ(i)];
  const put=([x,y,z]:Point)=>{
    let t=1;
    for(const c of ramps)t=Math.min(t,distance(c,x,z)/RUN);
    const drop=(SIDEWALK_HEIGHT-LIP_LEVEL)*(1-t);
    positions.push(x,y-drop,z);
    heights.push(FULL_FACE-drop);
    uv.push(x/repeat,z/repeat);
  };
  // The ordinary grid is much wider than a dropped kerb. Refine only
  // triangles touching a crossing, using the same rule on shared edges.
  // Interpolate the draped ground underneath, then apply the local drop.
  const triangle=(a:Point,b:Point,c:Point,depth:number)=>{
    if(depth<14){
      let longest=.57*.57,edge=-1;
      const q=[a,b,c];
      for(let k=0;k<3;k++){
        const u=q[k],v=q[(k+1)%3],dx=u[0]-v[0],dz=u[2]-v[2],d2=dx*dx+dz*dz;
        if(d2<=longest)continue;
        const x=(u[0]+v[0])/2,z=(u[2]+v[2])/2;
        for(const r of ramps)if(distance(r,x,z)<RUN+Math.sqrt(d2)/2){longest=d2;edge=k;break;}
      }
      if(edge>=0){
        const u=q[edge],v=q[(edge+1)%3],w=q[(edge+2)%3];
        const m:Point=[(u[0]+v[0])/2,(u[1]+v[1])/2,(u[2]+v[2])/2];
        triangle(u,m,w,depth+1);triangle(m,v,w,depth+1);return;
      }
    }
    put(a);put(b);put(c);
  };
  for(let i=0;i<p.count;i+=3)triangle(point(i),point(i+1),point(i+2),0);
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.deleteAttribute('normal');geo.computeVertexNormals();geo.computeBoundingBox();
  return heights;
}

type PavingAxis={x:number;z:number;along?:(x:number,z:number)=>number};
type Edge={a:LipPoint;b:LipPoint;bevel:number;axis?:PavingAxis;keepShortRemainder?:boolean};
type Attribute=T.BufferAttribute|T.InterleavedBufferAttribute;
// Coordinate keys cover the mapped area at sub-millimetre precision.
const vertexKey=(p:Attribute,i:number)=>Math.round(p.getX(i)*2048)*134217728+Math.round(p.getZ(i)*2048);
const alongCell=(a:number,b:number,min:number,max:number)=>
  Math.abs(a-b)<.001 && (Math.abs(a-min)<.001||Math.abs(a-max)<.001);

// Clipped neighbours need not share the same triangulation. A long
// leftover edge can oppose two shorter edges along one continuous top.
// Restrict this second pass to un-bevelled runs on the exact snapped line,
// with a single opposite owner and matching actual 3D points.
function gridGcd(a:number,b:number):number{
 a=Math.abs(a);b=Math.abs(b);while(b){const next=a%b;a=b;b=next;}return a;
}
type Run={edge:Edge;start:number;end:number;lo:number;hi:number;removed:[number,number][]};
function pointOnRun(run:Run,t:number):LipPoint{
 const {a,b}=run.edge, f=(t-run.start)/(run.end-run.start);
 return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f,a[3]+(b[3]-a[3])*f];
}
function* exteriorRuns(edges:Iterable<Edge>):Generator<void,Edge[]>{
 const all=[...edges], groups=new Map<string,Run[]>(),runs=new Map<Edge,Run>();
 let budget=0;
 for(const edge of all){
  if(++budget===384){budget=0;yield;}
  const ax=Math.round(edge.a[0]*2048),az=Math.round(edge.a[2]*2048),
    bx=Math.round(edge.b[0]*2048),bz=Math.round(edge.b[2]*2048);
  if(![ax,az,bx,bz].every(Number.isSafeInteger))continue;
  const dx=bx-ax,dz=bz-az;
  if(!Number.isSafeInteger(dx)||!Number.isSafeInteger(dz))continue;
  const g=gridGcd(dx,dz);if(!g)continue;
  const sign=dx<0||dx===0&&dz<0?-1:1,ux=dx/g*sign,uz=dz/g*sign;
  const useX=Math.abs(ux)>=Math.abs(uz),start=useX?ax:az,end=useX?bx:bz;
  const offset=ux*az-uz*ax;
  if(!Number.isSafeInteger(offset))continue;
  const key=ux+':'+uz+':'+offset;
  const run:Run={edge,start,end,lo:Math.min(start,end),hi:Math.max(start,end),removed:[]};
  runs.set(edge,run);const group=groups.get(key);if(group)group.push(run);else groups.set(key,[run]);
 }
 for(const group of groups.values()){
  if(++budget===384){budget=0;yield;}
  if(group.length<2)continue;
  const events=new Map<number,{begin:Run[];end:Run[]}>();
  const event=(p:number)=>{let e=events.get(p);if(!e)events.set(p,e={begin:[],end:[]});return e;};
  for(const run of group){
   if(++budget===384){budget=0;yield;}
   event(run.lo).begin.push(run);event(run.hi).end.push(run);
  }
  const points=[...events.keys()].sort((a,b)=>a-b),active=new Set<Run>();
  for(let i=0;i+1<points.length;i++){
   if(++budget===384){budget=0;yield;}
   const t=points[i],u=points[i+1],e=events.get(t)!;
   for(const r of e.end)active.delete(r);for(const r of e.begin)active.add(r);
   // More than two owners are ambiguous, and same-side or vertically
   // separated edges are not evidence of an internal shared boundary.
   if(active.size!==2)continue;
   const [a,b]=active;
   if(a.edge.bevel||b.edge.bevel||(a.start<a.end)===(b.start<b.end))continue;
   const matches=(p:number)=>{const v=pointOnRun(a,p),w=pointOnRun(b,p);
    return Math.abs(v[0]-w[0])<=1e-6&&Math.abs(v[1]-w[1])<=1e-6&&Math.abs(v[2]-w[2])<=1e-6;};
   if(!matches(t)||!matches(u))continue;
   a.removed.push([t,u]);b.removed.push([t,u]);
  }
 }
 const output:Edge[]=[];
 for(const edge of all){
  if(++budget===384){budget=0;yield;}
  const r=runs.get(edge);
  if(!r?.removed.length){output.push(edge);continue;}
  let at=r.lo;
  const pieces:[number,number][]=[];
  for(const [lo,hi] of r.removed){if(lo>at)pieces.push([at,lo]);at=Math.max(at,hi);}
  if(at<r.hi)pieces.push([at,r.hi]);
  if(r.start>r.end)pieces.reverse();
  for(const [lo,hi] of pieces){
   const a=pointOnRun(r,r.start<r.end?lo:hi),b=pointOnRun(r,r.start<r.end?hi:lo);
   // The original minimum applies to the authored edge, not to a
   // newly exposed portion of an originally drawable edge.
   const keepShortRemainder=Math.hypot(edge.b[0]-edge.a[0],edge.b[2]-edge.a[2])>=.005;
   output.push({...edge,a,b,keepShortRemainder});
  }
 }
 return output;
}

/** One edge accumulator per visible paving cell. Keep only the outline of
 * the actual triangles after river, carriageway and terrain clipping. This
 * also closes the outside of the footway and clipped junction returns. */
export class CurbBatch {
  private vertices=new Map<number,number>();
  private edges=new Map<number,Edge>();
  constructor(private bounds:number[],private repeat:number,private slopes:CrossingSlopes){}
  add(geo:T.BufferGeometry,width:number,projection:Projection,axis?:PavingAxis) {
    if(!geo.getAttribute('position').count)return;
    if(!geo.boundingBox)geo.computeBoundingBox();
    const ramps=geo.boundingBox ? this.slopes.candidates(geo.boundingBox) : [];
    const heights=ramps.length?rampGeometry(geo,ramps,this.repeat):undefined;
    const p=geo.getAttribute('position');
    const index=(i:number)=>{
      const key=vertexKey(p,i),stored=this.vertices.get(key);
      if(stored!==undefined)return stored;
      const id=this.vertices.size;this.vertices.set(key,id);return id;
    };
    const point=(i:number):LipPoint=>[p.getX(i),p.getY(i),p.getZ(i),heights?.[i]??FULL_FACE];
    const [x0,z0,x1,z1]=this.bounds;
    for(let i=0;i<p.count;i+=3){
      const ids=[index(i),index(i+1),index(i+2)];
      // A clipped sliver can collapse to A-A-B at Float32 or grid
      // precision. Its opposing edges must not cancel a real exterior
      // edge already owned by an adjacent pavement triangle.
      if(ids[0]===ids[1]||ids[1]===ids[2]||ids[2]===ids[0])continue;
      for(let j=0;j<3;j++){
        const k=(j+1)%3,id=ids[j],next=ids[k];
        const key=id*67108864+next;
        if(this.edges.delete(next*67108864+id)||this.edges.has(key))continue;
        const a=point(i+j),b=point(i+k);
        if(alongCell(a[0],b[0],x0,x1)||alongCell(a[2],b[2],z0,z1))continue;
        // Road masks are 20 mm wider on each side than the final surface.
        // A splayed top meets the asphalt across this clearance, and only
        // on the long edge of its own street. No extension around corners.
        const lateral=(p:LipPoint)=>(p[0]*projection.x+p[2]*projection.z+projection.bias)*width/2;
        const u=lateral(a),v=lateral(b),dx=b[0]-a[0],dz=b[2]-a[2];
        const front=(dx*projection.z-dz*projection.x)*u<0;
        const bevel=front&&Math.abs(u-v)<.002&&Math.abs(Math.abs(u)-width/2-.02)<.002
          ? Math.max(0,Math.min(Math.abs(u),Math.abs(v))-width/2) : 0;
        this.edges.set(key,{a,b,bevel,axis:bevel?axis:undefined});
      }
    }
  }
  *geometry():Generator<void,T.BufferGeometry|undefined>{
    this.vertices.clear();
    const edges=yield* exteriorRuns(this.edges.values());
    let count=0;
    for(const edge of edges)count+=edge.bevel?12:6;
    if(!count){this.edges.clear();return;}
    const pos=new Float32Array(count*3),uv=new Float32Array(count*2);
    // Style 31 has no lateral coordinate. Its spare byte holds the
    // exposed face in mm, constant vertically and interpolated along it.
    const style=new Uint8Array(count*2);
    let i=0,budget=0;
    for(const {a,b,bevel,axis,keepShortRemainder} of edges){
      if(++budget===384){budget=0;yield;}
      const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);
      if(length===0||length<.005&&!keepShortRemainder)continue;
      const nx=-dz/length,nz=dx/length;
      // The front follows the same signed metre coordinate as the top.
      // Recomputing it from a short clipped edge magnifies Float32 noise
      // far from the origin and reverses stone colours on one side.
      // End caps and returns still unwrap along their own edges.
      const tx=axis?.x??nz,tz=axis?.z??-nx;
      const put=(p:LipPoint,h:number,offset:number)=>{
        style[2*i]=CURB_STYLE;style[2*i+1]=Math.round(p[3]*1000);
        pos[3*i]=p[0]+nx*offset;pos[3*i+1]=p[1]-h;pos[3*i+2]=p[2]+nz*offset;
        uv[2*i]=(axis?.along?axis.along(p[0],p[2]):p[0]*tx+p[2]*tz)/this.repeat;uv[2*i+1]=h/this.repeat;
        i++;
      };
      const strip=(top:number,start:number,bottom:number,end:number)=>{
        put(a,top,start);put(a,bottom,end);put(b,top,start);
        put(b,top,start);put(a,bottom,end);put(b,bottom,end);
      };
      if(bevel)strip(0,0,.018,bevel);
      strip(bevel?.018:0,bevel,SIDEWALK_HEIGHT,bevel);
    }
    this.edges.clear();
    if(!i)return;
    const g=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(pos.subarray(0,i*3),3))
      .setAttribute('uv',new T.BufferAttribute(uv.subarray(0,i*2),2))
      .setAttribute('corridorMaterial',new T.BufferAttribute(style.subarray(0,i*2),2));
    g.computeVertexNormals();return g;
  }
}
