// Tenant points and walls © OpenStreetMap contributors, ODbL 1.0.
// Geofabrik Albania 2026-12-12. Widths and doorway positions are estimates.
import {inside} from '../tirana-city-completion/placementCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';

const barrikada='Rruga e Barrikadave',gurakuqi='Rruga Luigj Gurakuqi';
// Select the exposed wall explicitly. A nearest-edge query alone puts Europa
// on the party wall between 470177345 and 404972881, hidden inside a building.
// Node, name, trade, point, host, edge start and end, width, street if known.
const gallery='relation/9472591';
const bank='relation/9472592';
const west=[[219.66,-256.51],[234.27,-222.08]];
const mounts=[
 ['5922575598','Armir Farma','pharmacy',[223,-271.97],'682795153',[225.23,-273.45],[214.51,-268.5],4.35,barrikada],
 ['10101347122','Harli','cafe',[225.01,-256.1],gallery,...west,5.25],
 ['5418315322','Pastrim kimik','dry_cleaning',[236.84,-256.11],gallery,[231.06,-254.23],[233.82,-252.43],2.86,barrikada,true],
 ['10101347145','Dua','cafe',[236.33,-228.07],gallery,...west,5.7],
 ['10101347143','Oriole','cafe',[228.7,-245.18],gallery,...west,4.45],
 ['10738839805','Manna','cafe',[222.98,-249.6],gallery,...west,2.96],
 // The bank's surveyed point is deep inside the second gallery. Two street
 // views confirm the fascia on the west side. Keep the long offset explicit.
 ['4568853152','Intesa Sanpaolo','bank',[264.25,-202.19],bank,[242.07,-203.99],[255.26,-176.79],8.7,barrikada],
 ['7214507485','Europa Caffe','cafe',[279.45,-168.28],'470177345',[280.02,-162.85],[270.35,-169.41],5.9],
 ['4405609589','Tirana Bank','bank',[373.15,-171.52],'404972881',[407.1,-178.62],[356.52,-164.25],6.45,gurakuqi],
 ['11182219611','Rozafa Tuna','fast_food',[379.29,-196.99],'695679633',[372.69,-192.55],[379.06,-194.48],4.86,gurakuqi],
 ['12090355265','Alliverishi','restaurant',[371.42,-195.39],'695679633',[364.48,-206.09],[368.77,-195.81],4.6,gurakuqi]
];
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const hosts=new Set(mounts.map(row=>row[4]));

export function nineFrontages(world,stores){
 const buildings=new Map();
 for(const b of world.buildings)if(hosts.has(b.id)&&(b.id===gallery||b.id===bank?b.h===3.2:b.h>=3.6))buildings.set(b.id,b);
 const occupied=stores.filter(s=>hosts.has(s.buildingId)),added=[];
 for(const [node,name,kind,point,buildingId,a,b,width,street,court] of mounts){
  const host=buildings.get(buildingId);
  if(!host)continue;
  // The small shops sit inside the connecting structure, not the party
  // walls of the residential towers. Inner-ring normals point into the court.
  const low=buildingId===gallery||buildingId===bank;
  if(low&&(!host.holes?.length||!inside(...point,host.p,host.holes)))continue;
  const ring=court?host.holes.find(r=>r.some(q=>same(q,a))):host.p;
  if(!ring)continue;
  const edge=facadeEdges(ring).find(e=>(same(e.a,a)&&same(e.b,b))||(same(e.a,b)&&same(e.b,a)));
  const margin=width/2+(court?.15:.34);
  if(!edge||edge.length<2*margin)continue;
  const {ux,uz}=edge,nx=court?-edge.nx:edge.nx,nz=court?-edge.nz:edge.nz;
  const yaw=Math.atan2(nx,nz);
  const u=Math.min(edge.length-margin,Math.max(margin,(point[0]-edge.a[0])*ux+(point[1]-edge.a[1])*uz));
  const x=edge.a[0]+ux*u+nx*.025,z=edge.a[1]+uz*u+nz*.025,id='node/'+node;
  if(low&&[-.5,0,.5].some(t=>inside(x+ux*t*width+nx*.34,z+uz*t*width+nz*.34,host.p,host.holes)))continue;
  const limit=buildingId===bank?19.2:6.3;
  if(Math.hypot(x-point[0],z-point[1])>limit||stores.some(s=>s.id===id||s.id==='commercial-frontage/'+id))continue;
  if(occupied.some(s=>s.buildingId===buildingId&&Math.cos(s.yaw-yaw)>.98&&
    Math.abs((s.x-x)*nx+(s.z-z)*nz)<.65&&Math.abs((s.x-x)*ux+(s.z-z)*uz)<(s.width+width)/2+.15))continue;
  const site={id,buildingId,name,kind,shop:null,x,z,yaw,width,street,point,
   terrace:node==='7214507485',placementAccuracy:'Mapped tenant, estimated wall opening'};
  if(low)Object.assign(site,{shallowMount:true,hostHeight:host.h,lowGallery:true,
   placementAccuracy:'Mapped point inside one-storey gallery. Bay width and entrance unverified.'});
  // The old service-lane envelope overlaps the south wall of 695679633.
  // This second Rozafa record gets high lettering only. No ground-level
  // portal, tables, counters or window reservation within the traffic lane.
  if(node==='11182219611')Object.assign(site,{kind:'building-sign',mountHeight:3.96,
   signHeight:.5,panelDepth:.23,placementAccuracy:'Mapped tenant; high sign on estimated wall'});
  occupied.push(site);
  added.push(site);
 }
 return added;
}
