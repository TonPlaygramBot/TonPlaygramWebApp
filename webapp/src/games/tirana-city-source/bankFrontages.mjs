import {BANK_SERVICES,BANK_MOUNTS} from './bankServiceData.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
// Both the flat atlas and raised brand renderer must see the same updates.
// node/4405609589 has a dedicated Tirana Bank shop at the 9-Katëshi gallery.
const current=new Map(BANK_SERVICES.map(s=>[s.id,s]));
const mounts=new Map(BANK_MOUNTS.map(s=>[s.id,s]));
export function reconcileBankSigns(sites,buildings){
 const hosts=new Map();
 for(const b of buildings)if(b.p&&BANK_HOSTS.has(b.id))hosts.set(b.id,b);
 const keep=[],applied=new Set();
 for(const s of sites){
  if(s.category!=='bank'||!pointInUrbanBounds(s)){keep.push(s);continue;}
  const source=current.get(s.sourceId);
  if(!source||s.sourceId==='node/4405609589')continue;
  applied.add(s.sourceId);
  const mount=mounts.get(s.sourceId);
  if(mount&&hosts.has(mount.buildingId))keep.push(mountedBank(source,mount,hosts.get(mount.buildingId),s));
  else keep.push(source.category==='finance'?{...s,shop:'services'}:s);
 }
 for(const mount of BANK_MOUNTS){
  const host=hosts.get(mount.buildingId);
  if(host&&!applied.has(mount.id))keep.push(mountedBank(current.get(mount.id),mount,host));
 }
 return keep;
}
const BANK_HOSTS=new Set(BANK_MOUNTS.map(m=>m.buildingId));
function mountedBank(source,mount,host,old){
 const {yaw,buildingId}=mount;
 // Keep both panels inside the checked bay. The relief is centered over
 // the main panel. A service label does not assert the machine is here.
 const atmPlate=source.atm&&mount.width>=3.2 ? .86 : 0;
 const width=mount.width-atmPlate,x=mount.x-Math.cos(yaw)*atmPlate/2,z=mount.z+Math.sin(yaw)*atmPlate/2;
 const signHeight=Math.min(.86,width/4),mountHeight=Math.min(host.h-signHeight/2-.14,3.06);
 return {...old,id:'business/'+source.id+':'+buildingId,sourceId:source.id,buildingId,
  name:source.name,category:'bank',kind:'building-sign',x,z,yaw,width,signHeight,mountHeight,
  wallPlaque:true,atmPlate,panelDepth:.15,reliefDepth:.22,footprint:host.p,height:host.h,
  anchor:[source.x,source.z],match:'unique-containing-footprint',street:source.street||'',terrace:false,
  tags:{...old?.tags,name:source.name,amenity:'bank'},source:'https://www.openstreetmap.org/'+source.id,
  placementAccuracy:'OSM bank point projected onto an exposed wall of its containing footprint'};
}
