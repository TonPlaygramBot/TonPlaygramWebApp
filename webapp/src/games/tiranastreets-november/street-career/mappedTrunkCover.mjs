import {CANOPY_TREES} from '../../tirana-street-life/canopyRegistry.mjs';
import {withKavajeCanopy} from '../../tirana-street-life/kavajeCanopy.mjs';
import {keepSquareTree} from '../../tirana-environment/publicRealmCore.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';

const SIZE=20;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const key=(x,z)=>x+','+z;

// Arcade collision proxy for visible props. Not a simulation of materials or penetration.
export function buildTrunkCover(trees,ground){
 const cells=new Map();
 for(const t of trees){
  if(![t.x,t.z,t.crown,t.height].every(Number.isFinite)||t.crown<=0||t.height<=0)continue;
  const r=clamp(t.crown*.035,.11,.33),lo=ground(t.x,t.z)+.12,hi=lo+t.height*.53;
  const proxy={id:'tree:'+t.id,x:t.x,z:t.z,r,lo,hi};
  for(let x=Math.floor((t.x-r)/SIZE);x<=Math.floor((t.x+r)/SIZE);x++)
   for(let z=Math.floor((t.z-r)/SIZE);z<=Math.floor((t.z+r)/SIZE);z++){
    const k=key(x,z),list=cells.get(k)||[];list.push(proxy);cells.set(k,list);
   }
 }
 return (a,d,max)=>{
  if(!Number.isFinite(max)||max<=0)return null;
  const lx=Math.sign(d.x),lz=Math.sign(d.z),ax=d.x*d.x+d.z*d.z;
  const tx=lx?Math.abs(SIZE/d.x):Infinity,tz=lz?Math.abs(SIZE/d.z):Infinity;
  let x=Math.floor(a.x/SIZE),z=Math.floor(a.z/SIZE),at=0,best=max,hit=null;
  let nx=lx?((x+(lx>0?1:0))*SIZE-a.x)/d.x:Infinity,nz=lz?((z+(lz>0?1:0))*SIZE-a.z)/d.z:Infinity;
  const seen=new Set();
  for(let step=0;at<=best&&step<512;step++){
   for(const t of cells.get(key(x,z))||[]){
    if(seen.has(t))continue;seen.add(t);
    let lo=0,hi=best;
    const sx=a.x-t.x,sz=a.z-t.z,c=sx*sx+sz*sz-t.r*t.r;
    if(ax<1e-10){if(c>0)continue;}
    else{
     const b=sx*d.x+sz*d.z,disc=b*b-ax*c;
     if(disc<0)continue;
     const q=Math.sqrt(disc);
     lo=Math.max(lo,(-b-q)/ax);hi=Math.min(hi,(-b+q)/ax);
    }
    if(Math.abs(d.y)<1e-8){if(a.y<t.lo||a.y>t.hi)continue;}
    else{const p=(t.lo-a.y)/d.y,q=(t.hi-a.y)/d.y;lo=Math.max(lo,Math.min(p,q));hi=Math.min(hi,Math.max(p,q));}
    if(lo>hi||lo>=best)continue;
    const pointX=sx+d.x*lo,pointZ=sz+d.z*lo,y=a.y+d.y*lo,len=Math.hypot(pointX,pointZ);
    const normal=Math.abs(y-t.lo)<1e-6?{x:0,y:-1,z:0}:Math.abs(y-t.hi)<1e-6?{x:0,y:1,z:0}:
      len>1e-8?{x:pointX/len,y:0,z:pointZ/len}:undefined;
    best=lo;hit={distance:lo,objectId:t.id,normal};
   }
   if(nx<nz){at=nx;nx+=tx;x+=lx;}else{at=nz;nz+=tz;z+=lz;}
   if(!Number.isFinite(at))break;
  }
  return hit;
 };
}
let mapped;
export function mappedTrunkCover(a,d,max){
 mapped??=buildTrunkCover(CANOPY_TREES.map(withKavajeCanopy).filter(keepSquareTree),groundHeight);
 return mapped(a,d,max);
}
