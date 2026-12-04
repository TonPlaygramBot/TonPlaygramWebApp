import {insideRing} from './surfaceCore.mjs';
const cell=(x,z,size)=>`${Math.floor(x/size)}:${Math.floor(z/size)}`;
const nearPoint=(x,z,a,b)=>{
 const dx=b[0]-a[0],dz=b[1]-a[1],den=dx*dx+dz*dz;
 if(!den)return {distance:Infinity,x:0,z:0};
 const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/den));
 const X=a[0]+dx*t,Z=a[1]+dz*t;return {distance:Math.hypot(X-x,Z-z),x:X,z:Z};
};
/** Preserve measured positions only where this game's streets can support them.
 * Treat the geometric/metadata filters as acceptance, never reposition a point. */
export function withMappedLamps(estimated,rows,world,roadsNear,blocked) {
 const buildings=new Map(), size=32;
 for(const b of world.buildings??[]){
  if(!Array.isArray(b.p)||b.p.length<3||b.minHeight>2)continue;
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const [x,z] of b.p){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);}
  for(let i=Math.floor(x0/size);i<=Math.floor(x1/size);i++)for(let j=Math.floor(z0/size);j<=Math.floor(z1/size);j++){
   const k=`${i}:${j}`;if(!buildings.has(k))buildings.set(k,[]);buildings.get(k).push(b.p);
  }
 }
 const mapped=[],bins=new Map(),seen=new Set();
 const hasNearby=(x,z,r)=>{
  const i=Math.floor(x/size),j=Math.floor(z/size);
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)if((bins.get(`${a}:${b}`)??[]).some(p=>Math.hypot(x-p.x,z-p.z)<r))return true;
  return false;
 };
 for(const [id,x,z,recordedHeight,_type,mount] of rows){
  if(!Number.isSafeInteger(id)||seen.has(id)||![x,z].every(Number.isFinite)||mount&&mount!=='pole')continue;
  const bounds=world.bounds;
  if(bounds&&(x<bounds[0]||x>bounds[2]||z<bounds[1]||z>bounds[3]))continue;
  if(blocked(x,z,.25)||hasNearby(x,z,.8))continue;
  if((buildings.get(cell(x,z,size))??[]).some(p=>insideRing([x,z],p)))continue;
  let best;
  for(const road of roadsNear(x,z)){
   if(road.walk||road.cycle||road.bridge||road.tunnel||road.layer||road.w<3||['no','private'].includes(road.access))continue;
   const q=nearPoint(x,z,road.a,road.b),offset=q.distance-road.w/2;
   if(offset<.25||offset>6||best&&best.offset<=offset)continue;
   best={q,offset,road};
  }
  if(!best)continue;
  const {q,road}=best, height=Number.isFinite(recordedHeight)&&recordedHeight>=3&&recordedHeight<=12?recordedHeight:6.4;
  const p={x,z,height,yaw:Math.atan2(z-q.z,q.x-x),road:road.name||'',style:'street-arm',sourceNodeId:id};
  mapped.push(p);seen.add(id);
  const k=cell(x,z,size);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(p);
 }
 return [...mapped,...estimated.filter(p=>!hasNearby(p.x,p.z,17))];
}
