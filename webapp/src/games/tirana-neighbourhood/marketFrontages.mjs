import {facadeEdges,segmentDistance} from '../tirana-city-source/sourceCore.mjs';
import {inside,spatialIndex,bounds} from '../tirana-city-completion/placementCore.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';

const marketKinds=new Set(['supermarket','convenience','greengrocer']);
const reservedKinds=new Set(['church','school','industrial','construction','university','cathedral','mosque','warehouse','house','detached','garage']);
const nameKey=s=>(s||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const sourceKey=s=>s.source?.match(/openstreetmap\.org\/((?:node|way|relation)\/\d+)$/)?.[1]??s.id;

/** A missing layer of physical storefronts, not newly identified businesses.
 * Keep stored OSM locations and use only a road-facing, clear original insert. */
export function recoverRegionalMarketFrontages(world,sites,owned=[]){
 const buildings=world.buildings.filter(b=>b.p?.length>=3);
 const byId=new Map(buildings.map(b=>[String(b.id),b]));
 const nearbyBuildings=spatialIndex(buildings,b=>bounds(b.p),48);
 const nearbyRoads=spatialIndex(world.roads.filter(r=>!r.bridge&&!r.tunnel&&Number.isFinite(r.w)),r=>bounds([r.a,r.b]),48);
 const existing=new Set(owned.map(sourceKey));
 const neighbors=spatialIndex(owned.filter(o=>Number.isFinite(o.x)&&Number.isFinite(o.z)),o=>[o.x,o.z,o.x,o.z],32);
 const recovered=new Map(),acceptedByHost=new Map();
 for(const s of sites){
  const category=s.shop||s.kind,key=nameKey(s.name);
  if(!marketKinds.has(category)||!key||/^(supermarket|market|convenience|greengrocer|dyqan)$/.test(key)
      ||existing.has(sourceKey(s))||!/^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/.test(s.source||''))continue;
  const b=byId.get(String(s.buildingId));
  if(!b||b.h<3.05||b.special||b.parentBuildingId||reservedKinds.has(b.tags?.building))continue;
  if(!Number.isFinite(s.width)||!Number.isFinite(s.yaw)||!pointInUrbanBounds(s,4))continue;
  if(neighbors(s.x,s.z,9).some(o=>Math.hypot(s.x-o.x,s.z-o.z)<Math.max(2.6,Math.min(8.8,(Number(o.width)||4)/2+2.55))))continue;
  const width=Math.min(4.6,s.width),edge=facadeEdges(b.p).find(e=>{
   const u=(s.x-e.a[0])*e.ux+(s.z-e.a[1])*e.uz;
   return u>=width/2+.16&&u<=e.length-width/2-.16&&Math.cos(s.yaw-e.yaw)>.997&&segmentDistance(s.x,s.z,e.a,e.b)<.30;
  });
  if(width<2.45||!edge)continue;
  const roads=nearbyRoads(s.x,s.z,29);
  const facesRoad=roads.some(r=>{
   const d=segmentDistance(s.x,s.z,r.a,r.b);
   return d>(r.walk?1.25:r.w/2+.60)&&d<(r.walk?15:23)&&segmentDistance(s.x+edge.nx*2,s.z+edge.nz*2,r.a,r.b)<d-.60;
  });
  if(!facesRoad)continue;
  const other=nearbyBuildings(s.x,s.z,5);
  const clashes=[-.49,-.25,0,.25,.49].some(u=>{
   const x=s.x+edge.ux*width*u+edge.nx*.31,z=s.z+edge.uz*width*u+edge.nz*.31;
   return roads.some(r=>!r.walk&&segmentDistance(x,z,r.a,r.b)<r.w/2+.56)||
    other.some(o=>o!==b&&inside(x,z,o.p,o.holes||[]));
  });
  if(clashes)continue;
  const hostKey=String(b.id),sameHost=acceptedByHost.get(hostKey)||[];
  // Two real tenants can share a long block. Reject aliases and require
  // non-overlapping frontage spans, even if two pins are mapped inside it.
  if(sameHost.some(p=>p.name===key||Math.hypot(p.x-s.x,p.z-s.z)<(p.width+width)/2+.7))continue;
  recovered.set(s.id,width);
  sameHost.push({x:s.x,z:s.z,width,name:key});
  acceptedByHost.set(hostKey,sameHost);
 }
 return recovered;
}

/** Decorative shallow market fascia; independent ground plane, collision and
 * gameplay entrance are unchanged. Type styling is original, not a photo. */
export function regionalMarketFrontage(s,width){
 const parts=[],box=(color,x,y,z,w,h,d)=>parts.push({shape:'box',color,p:[x,y,z],s:[w,h,d]});
 const frame=0x60706a,glass=0x546b70;
 const w=width;
 box(0x354845,0,1.35,.038,w,2.58,.065);
 box(0x3b5148,0,2.72,.077,w,.44,.09);
 box(0x7b8f85,0,.15,.080,w-.1,.17,.08);
 for(const side of [-1,1]){
  const x=side*w*.333;
  box(glass,x,1.31,.083,w*.306,1.94,.036);
  parts.at(-1).shopGlass=true;
  box(frame,x,2.33,.100,w*.306,.063,.04);
  box(0x918c61,x,.45,.105,w*.22,.20,.045);
  box(frame,side*w*.482,1.38,.103,.055,2.42,.06);
 }
 box(0x405b5d,0,1.32,.094,w*.32,2.16,.038);
 parts.at(-1).shopGlass=true;
 box(frame,0,1.31,.123,.045,2.10,.05);
 for(const side of [-1,1])box(0xb3bbb2,side*w*.048,1.16,.131,.025,.16,.025);
 const signs=[{text:s.name,p:[0,2.72,.133],s:[w-.14,.31,1],bg:'#344d42',fg:'#fff3df',yaw:0,plain:true,frontage:true}];
 return {id:s.id,x:s.x,z:s.z,yaw:s.yaw,type:'regional-market-frontage',parts,signs};
}
