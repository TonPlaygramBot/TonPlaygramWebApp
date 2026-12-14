// Delijorgji · shop=pastry, node 6177290870 v3, way 659792494.
// Geofabrik Albania 2026-12-12. © OpenStreetMap contributors, ODbL 1.0.
// The POI is inside the block. Project it to the only clear wall facing
// its address. Neither a terrace nor a surveyed entrance is recorded.
import {inside,distance} from '../tirana-city-completion/placementCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';

const id='node/6177290870',buildingId='659792494',street='Rruga e Kavajës';
const point=[-2013.91,509.81],width=3.65;
const a=[-2026.58,510.1],b=[-2013.15,505.21];
const same=(p,q)=>p[0]===q[0]&&p[1]===q[1];
export function reviewedKavajeFrontage(world,stores){
 const host=world.buildings.find(f=>f.id===buildingId);
 if(!host||host.h<3.6||!inside(...point,host.p,host.holes))return [];
 const edge=facadeEdges(host.p).find(e=>same(e.a,a)&&same(e.b,b)||same(e.a,b)&&same(e.b,a));
 if(!edge)return [];
 const {ux,uz,nx,nz,yaw,length}=edge;
 const u=(point[0]-edge.a[0])*ux+(point[1]-edge.a[1])*uz;
 if(Math.min(u,length-u)<width*.5+.35)return [];
 // LandmarkDetails builds a continuous Delijorgji sill 34 cm from the
 // shell. Start just outside it, as with the existing shallow inserts.
 const x=edge.a[0]+ux*u+nx*.36,z=edge.a[1]+uz*u+nz*.36;
 if(stores.some(s=>s.id===id||s.id.endsWith('/'+id)||Math.hypot(s.x-x,s.z-z)<(s.width+width)*.5+.44))return [];
 if(!world.roads.some(r=>r.name===street&&!r.walk&&!r.tunnel&&!r.bridge&&
    distance([x+12*nx,z+12*nz],r.a,r.b)<10&&
    distance([x,z],r.a,r.b)>distance([x+nx,z+nz],r.a,r.b)+.7))return [];
 return [{id,buildingId,x,z,width,yaw,street,point,name:'Elinikon',kind:'pastry',shop:'pastry',
  terrace:false,shallowMount:true,placementAccuracy:'Mapped tenant and street. Opening and dimensions estimated.'}];
}
