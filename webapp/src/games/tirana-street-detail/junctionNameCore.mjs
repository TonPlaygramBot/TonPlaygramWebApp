import {spatialIndex} from '../tirana-city-completion/placementCore.mjs';

const dot=(a,b)=>a.dx*b.dx+a.dz*b.dz;
const point=p=>[p.x,p.z,p.x,p.z];
const blocked=v=>v==='private'||v==='no';
const eligible=r=>r.w>=3&&r.w<=15&&!r.bridge&&!r.tunnel&&Number(r.layer??r.tags?.layer??0)===0&&
  !blocked(r.access??r.tags?.access)&&!blocked(r.motorVehicle??r.tags?.motor_vehicle)&&
  !['motorway','trunk','track','service','motorway_link','trunk_link'].includes(r.highway??r.tags?.highway)&&
  !r.tags?.junction&&r.tags?.covered!=='yes'&&r.tags?.sidewalk!=='no'&&
  typeof r.name==='string'&&/^(Rruga|Bulevardi|Rrugica) .+/u.test(r.name);

// Preserve the original, conservative exclusions in the first pass so
// other street furniture keeps its clearance. Shared infill then uses the
// actual placed signs. Neither renderer instantiates the old sample posts.
export function previousPlates(roads){
 const out=[];
 roads.forEach((r,i)=>{
  if(r.walk||!r.name)return;
  const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
  if(!len)return;
  const add=(along,across)=>out.push({name:r.name,x:r.a[0]+(dx*along+dz*across)/len,z:r.a[1]+(dz*along-dx*across)/len});
  if(i%55===0)add(0,r.w/2+1.5);
  if(!r.bridge&&len>24)add(Math.min(len*.5,18),r.w/2+1.65);
 });
 return out;
}

// Offline only. Archive and original centre use separate namespaces. The
// centre lacks node ids and must share an exact stored endpoint. Never snap.
export function planJunctionNames(roads,clear,prior=previousPlates(roads)){
 const joints=new Map(),old=spatialIndex(prior,point);
 for(const r of roads){
  if(r.walk||r.cycle)continue;
  for(const [a,b,id] of [[r.a,r.b,r.nodeA],[r.b,r.a,r.nodeB]]){
   const key=id!=null?'osm:'+id:'centre:'+a.join(',');
   if(!joints.has(key))joints.set(key,[]);
   const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
   joints.get(key).push({r,a,len,dx:(b[0]-a[0])/len,dz:(b[1]-a[1])/len});
  }
 }
 const chosen=[],spacing=new Map();
 for(const [id,arms] of joints){
  if(arms.length<3||arms.length>4)continue;
  const [x0,z0]=arms[0].a;
  if(arms.some(v=>!eligible(v.r)||v.a[0]!==x0||v.a[1]!==z0||v.len<.35))continue;
  const names=[...new Set(arms.map(v=>v.r.name))].sort();
  if(names.length!==2)continue;
  const groups=names.map(n=>arms.filter(v=>v.r.name===n));
  if(groups.some(g=>g.length>2||g.length===2&&dot(g[0],g[1])>-.88))continue;
  // Intersect the two setback lines. The entire blade envelope (radius
  // 1.08 m) must clear both kerbs. A T-junction supplies just two corners.
  outer:for(const u of groups[0])for(const v of groups[1]){
   const c=dot(u,v);
   if(Math.abs(c)>.48)continue;
   const s=Math.sqrt(1-c*c);
   const a=(v.r.w/2+1.39)/s,b=(u.r.w/2+1.39)/s;
   if(a+b*c>u.len||b+a*c>v.len)continue;
   const x=+(x0+u.dx*a+v.dx*b).toFixed(2),z=+(z0+u.dz*a+v.dz*b).toFixed(2);
   const near=p=>Math.hypot(x-p.x,z-p.z);
   if(old(x,z,30).some(p=>near(p)<(names.includes(p.name)?28:5)))continue;
   if(names.some(n=>spacing.get(n)?.some(p=>near(p)<145))||chosen.some(p=>near(p)<46)||!clear(x,z))continue;
   const entry={id,x,z,names,angles:[u,v].map(q=>+Math.atan2(-q.dz,q.dx).toFixed(5))};
   chosen.push(entry);
   for(const n of names){
    if(!spacing.has(n))spacing.set(n,[]);
    spacing.get(n).push(entry);
   }
   break outer;
  }
 }
 return chosen;
}
