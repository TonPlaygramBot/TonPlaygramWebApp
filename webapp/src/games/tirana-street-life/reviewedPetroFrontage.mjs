import {facadeEdges,segmentDistance} from '../tirana-city-source/sourceCore.mjs';

const BUILDING='728217060', TENANT='node/11643279495';
const POINT=[867.84616,228.25053]; // Retained OSM tenant point, in the existing city frame.
const EDGE=[[864.5,226.58],[872.55,225.75]];
const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export const isReviewedOneWall=(id,e)=>id===BUILDING&&((equal(e.a,EDGE[0])&&equal(e.b,EDGE[1]))||(equal(e.b,EDGE[0])&&equal(e.a,EDGE[1])));

/** Street View confirms identity/style only; the mount is the unchanged OSM wall. */
export function reviewedPetroFrontage(world,stores){
 if(stores.some(s=>s.id===TENANT||s.id==='commercial-frontage/'+TENANT))return [];
 const host=world.buildings.find(b=>String(b.id)===BUILDING);
 if(!host?.p||!Number.isFinite(host.h)||host.h<3.1)return [];
 const edge=facadeEdges(host.p).find(e=>isReviewedOneWall(BUILDING,e));
 if(!edge||edge.nz>-.9)return [];
 const roads=world.roads.filter(r=>r.way==='174365983'&&!r.walk);
 if(!roads.some(r=>{
   const d=segmentDistance(edge.x,edge.z,r.a,r.b);
   return d>=r.w/2-.45&&d<6&&segmentDistance(edge.x+edge.nx,edge.z+edge.nz,r.a,r.b)<d;
 })) return [];
 return [{id:TENANT,buildingId:BUILDING,name:'One',kind:'telecommunication',
   shop:'telecommunication',x:edge.x+edge.nx*.025,z:edge.z+edge.nz*.025,
   yaw:edge.yaw,width:Math.min(7.4,edge.length-.4),street:'Rruga Petro Nini Luarasi',
   terrace:false,point:POINT,placementAccuracy:'Reviewed street-facing wall; dimensions are game estimates',
   visualStyle:'petro-one-reviewed'}];
}
