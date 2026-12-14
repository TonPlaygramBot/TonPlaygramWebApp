// Tenant points and walls © OpenStreetMap contributors, ODbL 1.0.
// Geofabrik Albania 2026-12-12. Widths and doorway positions are estimates.
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';

const barrikada='Rruga e Barrikadave',gurakuqi='Rruga Luigj Gurakuqi';
// Select the exposed wall explicitly. A nearest-edge query alone puts Europa
// on the party wall between 470177345 and 404972881, hidden inside a building.
// Node, name, trade, point, host, edge start and end, width, street if known.
const mounts=[
 ['5922575598','Armir Farma','pharmacy',[223,-271.97],'682795153',[225.23,-273.45],[214.51,-268.5],4.35,barrikada],
 ['10101347122','Harli','cafe',[225.01,-256.1],'682795153',[219.66,-256.51],[229.85,-261.61],5.75],
 ['5418315322','Pastrim kimik','dry_cleaning',[236.84,-256.11],'682795153',[229.85,-261.61],[239.63,-254.52],4.65,barrikada],
 ['10101347145','Dua','cafe',[236.33,-228.07],'682795152',[234.27,-222.08],[244.73,-226.56],5.7],
 ['7214507485','Europa Caffe','cafe',[279.45,-168.28],'470177345',[280.02,-162.85],[270.35,-169.41],5.9],
 ['4405609589','Tirana Bank','bank',[373.15,-171.52],'404972881',[407.1,-178.62],[356.52,-164.25],6.45,gurakuqi],
 ['11182219611','Rozafa Tuna','fast_food',[379.29,-196.99],'695679633',[372.69,-192.55],[379.06,-194.48],4.86,gurakuqi],
 ['12090355265','Alliverishi','restaurant',[371.42,-195.39],'695679633',[364.48,-206.09],[368.77,-195.81],4.6,gurakuqi]
];
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const hosts=new Set(mounts.map(row=>row[4]));

export function nineFrontages(world,stores){
 const buildings=new Map();
 for(const b of world.buildings)if(hosts.has(b.id)&&b.h>=3.6)buildings.set(b.id,b);
 const occupied=stores.filter(s=>hosts.has(s.buildingId)),added=[];
 for(const [node,name,kind,point,buildingId,a,b,width,street] of mounts){
  const host=buildings.get(buildingId);
  if(!host)continue;
  const edge=facadeEdges(host.p).find(e=>(same(e.a,a)&&same(e.b,b))||(same(e.a,b)&&same(e.b,a)));
  const margin=width/2+.34;
  if(!edge||edge.length<2*margin)continue;
  const {ux,uz,nx,nz,yaw}=edge;
  const u=Math.min(edge.length-margin,Math.max(margin,(point[0]-edge.a[0])*ux+(point[1]-edge.a[1])*uz));
  const x=edge.a[0]+ux*u+nx*.025,z=edge.a[1]+uz*u+nz*.025,id='node/'+node;
  if(Math.hypot(x-point[0],z-point[1])>6.3||stores.some(s=>s.id===id||s.id==='commercial-frontage/'+id))continue;
  if(occupied.some(s=>s.buildingId===buildingId&&Math.cos(s.yaw-yaw)>.98&&
    Math.abs((s.x-x)*nx+(s.z-z)*nz)<.65&&Math.abs((s.x-x)*ux+(s.z-z)*uz)<(s.width+width)/2+.15))continue;
  const site={id,buildingId,name,kind,shop:null,x,z,yaw,width,street,point,
   // Dua already owns a courtyard table from the outdoor seating registry.
   terrace:node==='7214507485',placementAccuracy:'Mapped tenant, estimated wall opening'};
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
