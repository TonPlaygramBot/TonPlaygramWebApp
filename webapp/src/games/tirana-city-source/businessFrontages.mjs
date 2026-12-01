import {facadeEdges} from './sourceCore.mjs';
import {spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import {segmentDistance} from '../tirana-street-detail/roadDetailCore.mjs';
const kinds=new Set(['hotel','bank','mall']);
const ownedMatches=new Set(['source-building-id','unique-containing-footprint']);
/** Existing registry determines exact identity. Ground-floor shapes are
 * authored, not surveyed doors. The old fascia remains the fallback if a
 * frontage is ambiguous, too narrow, or has any other façade/sign owner. */
export function businessFrontageSites(sites,world,occupiedIds,hasExistingArtwork,blocked=()=>false) {
 const buildings=new Map(world.buildings.map(b=>[String(b.id),b]));
 const roads=world.roads.filter(r=>r.name&&!r.walk&&!r.bridge&&!r.tunnel);
 const roadIndex=spatialIndex(roads,r=>[Math.min(r.a[0],r.b[0]),Math.min(r.a[1],r.b[1]),Math.max(r.a[0],r.b[0]),Math.max(r.a[1],r.b[1])],48);
 const selected=new Set(),chosen=new Map();
 const ordered=[...sites].sort((a,b)=>Number(b.match==='source-building-id')-Number(a.match==='source-building-id')||a.id.localeCompare(b.id,'en'));
 for(const s of ordered){
  const key=String(s.buildingId),b=buildings.get(key);
  if(!b||b.special||!b.p?.length||!Number.isFinite(b.h)||b.h<4||!Number.isFinite(s.width)||!Number.isFinite(s.yaw)||
   occupiedIds.has(key)||selected.has(key)||hasExistingArtwork(s.name)||
   !kinds.has(s.category)||!ownedMatches.has(s.match)||!s.sourceId)continue;
  const sn=Math.sin(s.yaw),cn=Math.cos(s.yaw),variants=[];
  for(const edge of facadeEdges(b.p)){
   if(edge.length<3||sn*edge.nx+cn*edge.nz<.96)continue;
   const dx=s.x-edge.a[0],dz=s.z-edge.a[1],u=dx*edge.ux+dz*edge.uz,depth=dx*edge.nx+dz*edge.nz;
   if(u<.9||u>edge.length-.9||depth<0||depth>1.4)continue;
   const width=Math.min(s.width,Math.min(u,edge.length-u)*2-.24,s.category==='mall'?6:s.category==='bank'?4.2:4.8);
   if(width<2)continue;
   const x=edge.a[0]+edge.ux*u,z=edge.a[1]+edge.uz*u;
   if(blocked(x,z,Math.max(width/2+.22,1.1)))continue;
   // Require a named public street ahead. No geometry on a blind back wall or
   // in the opposite-facing side of a shared neighbouring footprint.
   const near=roadIndex(x,z,35).some(r=>{
    const ax=(r.a[0]+r.b[0])/2,az=(r.a[1]+r.b[1])/2;
    const dist=segmentDistance(x,z,r.a,r.b);
    return dist<=30&&dist>Math.max(1.2,(r.w||r.width||2)/2+.28)&&(ax-x)*edge.nx+(az-z)*edge.nz>1.5;
   });
   if(near)variants.push({x,z,yaw:edge.yaw,width,depth});
  }
  const v=variants.sort((a,b)=>Math.abs(a.depth-.5)-Math.abs(b.depth-.5)||b.width-a.width)[0];
  if(!v)continue;
  selected.add(key);chosen.set(s.id,{...s,x:v.x,z:v.z,yaw:v.yaw,width:v.width,facadeEntrance:true,
    mountHeight:Math.min(b.h-.38,3.08),signHeight:Math.min(.5,Math.max(.34,v.width/8))});
 }
 return sites.map(site=>chosen.get(site.id)||site);
}
