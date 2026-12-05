// Conservative acceptance gate for reviewed, licensed Tirana residential shells.
// This module does not approve sources or write game data. It checks the proposed
// world-metre outline against both exact game worlds and playable Racing routes.
import {segmentDistance} from '../src/games/tirana-city-source/sourceCore.mjs';

const edges=ring=>ring.map((a,i)=>[a,ring[(i+1)%ring.length]]);
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const area=ring=>Math.abs(edges(ring).reduce((s,[a,b])=>s+a[0]*b[1]-a[1]*b[0],0))/2;
const bbox=ring=>[Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))];
const nearby=(a,b,pad=0)=>b[2]+pad>=a[0]&&b[0]-pad<=a[2]&&b[3]+pad>=a[1]&&b[1]-pad<=a[3];
const dist=(p,a,b)=>segmentDistance(p[0],p[1],a,b);
function distance(a,b,c,d){
 if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;
 return Math.min(dist(a,c,d),dist(b,c,d),dist(c,a,b),dist(d,a,b));
}
function contains(p,ring){
 let inside=false;
 for(const [a,b] of edges(ring)){
  if(((a[1]>p[1])!==(b[1]>p[1]))&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
}
const ringGap=(a,b)=>contains(a[0],b)||contains(b[0],a)?0:Math.min(...edges(a).flatMap(([p,q])=>edges(b).map(([r,s])=>distance(p,q,r,s))));
const validRing=r=>Array.isArray(r)&&r.length>=3&&r.length<=64&&r.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))&&
 area(r)>=45&&new Set(r.map(p=>p.join(':'))).size===r.length&&
 edges(r).every(([a,b],i)=>edges(r).every(([c,d],j)=>i===j||same(a,d)||same(b,c)||distance(a,b,c,d)>1e-6));

export function checkResidentialInfill(record,worlds,routes){
 const result={id:record?.id,accepted:false,reasons:[],worlds:[],routeClearance:null};
 const add=(msg)=>result.reasons.push(msg);
 if(!validRing(record?.p)||!/^\d+$/.test(String(record?.id))||!Number.isFinite(record?.h)||record.h<6||record.h>100||
    !['apartments','villa'].includes(record?.residentialType)||!['observed_estimate','source_dimension'].includes(record?.heightSource)||
    !/^https:\/\//.test(record?.geometrySource||'')||!/^https:\/\//.test(record?.visualSource||'')||
    !/^\d{4}-\d{2}(?:-\d{2})?$/.test(record?.visualDate||'')||!['ODbL-1.0','CDLA-Permissive-2.0'].includes(record?.geometryLicense)){
  add('invalid ring or missing source, height or visual review metadata');return result;
 }
 if(worlds.length!==2||routes.length!==20){add('both gameplay map variants and all 20 route geometries are required');return result;}
 const p=record.p,pb=bbox(p),pe=edges(p);
 for(const [key,w] of worlds){
  const row={key,nearestRoad:null,extraRoadBuffer:null};result.worlds.push(row);
  if(w.buildings.some(b=>String(b.id)===String(record.id)))add(key+': existing building ID');
  if(w.buildings.some(b=>b.p&&nearby(pb,bbox(b.p),3.5)&&ringGap(p,b.p)<3.5))add(key+': overlaps or is less than 3.5m from an existing building');
  const protectedRings=[...(w.parks??[]),...(w.water??[]),...(w.areas??[]),...(w.waterAreas??[]).flatMap(x=>x.polygons?.map(y=>y.outer)??[])];
  if(protectedRings.some(q=>Array.isArray(q)&&q.length>=3&&Array.isArray(q[0])&&nearby(pb,bbox(q),.1)&&ringGap(p,q)<=.1))add(key+': overlaps protected park, plaza or water');
  let nearest=Infinity,buffer=Infinity;
  for(const r of w.roads){
   if(r.bridge||r.tunnel||!nearby(pb,bbox([r.a,r.b]),60))continue;
   const gap=contains(r.a,p)||contains(r.b,p)?0:Math.min(...pe.map(([a,b])=>distance(r.a,r.b,a,b)));
   if(!r.walk)nearest=Math.min(nearest,gap);
   buffer=Math.min(buffer,gap-Math.max(8,(Number(r.w)||6)/2+5));
  }
  row.nearestRoad=Number.isFinite(nearest)?nearest:null; row.extraRoadBuffer=Number.isFinite(buffer)?buffer:null;
  if(nearest>45)add(key+': no active road within 45m');
  if(buffer<0)add(key+': inside road or footpath buffer');
 }
 let clearance=Infinity;
 for(const route of routes){
  if(!Array.isArray(route.points)||route.points.length<3||!route.points.every(p=>p.length===2&&p.every(Number.isFinite))){add('invalid route geometry');continue;}
  for(const [i,[a,b]] of edges(route.points).entries()){
   const gap=contains(a,p)||contains(b,p)?0:Math.min(...pe.map(([c,d])=>distance(a,b,c,d)));
   const half=Math.max(6,(Number(route.widths?.[i])||0)/2);
   clearance=Math.min(clearance,gap-half);
  }
 }
 result.routeClearance=Number.isFinite(clearance)?clearance:null;
 if(clearance<15)add('within 15m of the Racing ribbon');
 result.accepted=result.reasons.length===0;
 return result;
}
