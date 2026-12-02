import {facadeEdges,segmentDistance} from '../tirana-city-source/sourceCore.mjs';

// Dated street reference distinguishes these public-facing neighbors.
// Anchors use existing OSM walls, not measurements from Google imagery.
const SITES=[
 ['736721581',[[1195.62,199.43],[1194.27,207.6]],.57,3.55,.43,2.79,'SPAR',0xc83235,0xfff8ed,'spar'],
 ['682723386',[[1193.48,211.16],[1194.27,207.6]],.48,2.66,.06,2.62,'PAJISJE ELEKTRIKE',0x314a62,0xe7dfca,'electric'],
 ['682723386',[[1193.53,221.76],[1194.23,218.7]],.48,2.50,.06,2.58,'PIZZA ROMEA',0x262824,0xf7ead5,'pizza'],
 ['682723386',[[1193.53,221.76],[1194.23,218.7]],.48,1.42,3.18,2.45,'ENERGY GYM',0x252725,0xeb492e,'gym'],
];
const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export function todiSparFrontages(world){
 const roads=world.roads.filter(r=>r.way==='553084732'&&!r.walk);
 return SITES.flatMap(([id,p,t,width,base,height,name,fascia,lettering,style])=>{
  const host=world.buildings.find(b=>String(b.id)===id);
  if(!host?.p||!(host.h>=base+height))return [];
  const edge=facadeEdges(host.p).find(e=>(equal(e.a,p[0])&&equal(e.b,p[1]))||(equal(e.b,p[0])&&equal(e.a,p[1])));
  if(!edge||edge.nx<.9||width/2>Math.min(t,1-t)*edge.length)return [];
  const x=p[0][0]+(p[1][0]-p[0][0])*t+edge.nx*.06,z=p[0][1]+(p[1][1]-p[0][1])*t+edge.nz*.06;
  if(!roads.some(r=>segmentDistance(x,z,r.a,r.b)<9))return [];
  const clear=(dx,dz,radius)=>roads.every(r=>segmentDistance(x+dx,z+dz,r.a,r.b)>r.w/2+radius+1.20);
  if(!clear(edge.nx*.95,edge.nz*.95,.30))return [];
  const furniture=style==='pizza'&&[-.72,0,.72].every(u=>{
   const dx=edge.nx*.82+Math.cos(edge.yaw)*u,dz=edge.nz*.82-Math.sin(edge.yaw)*u;
   return clear(dx,dz,.54)&&world.roads.every(r=>!r.walk||segmentDistance(x+dx,z+dz,r.a,r.b)>r.w/2+.54);
  });
  return [{name,x,z,y:base+height/2,yaw:edge.yaw,width,base,height,fascia,lettering,style,furniture,
   elevation:base>3?'upper':'street',buildingId:id,approximate:true}];
 });
}
