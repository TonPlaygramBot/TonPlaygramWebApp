import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {resolve,join} from 'node:path';
import {WORLD} from '../src/games/tiranastreets/shared/world.mjs';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {EAST} from '../src/games/tirana-east/data.mjs';
import {STREET_LIFE} from '../src/games/tirana-street-life/registry.mjs';
import {BUSINESS_SIGNS} from '../src/games/tirana-city-source/businessSignRegistry.mjs';
import {REFERENCE_BUILDINGS} from '../src/games/tirana-city-source/profiles.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {reviewedPetroFrontage} from '../src/games/tirana-street-life/reviewedPetroFrontage.mjs';
import {boulevardStorefronts} from '../src/games/tirana-street-life/boulevardBusinesses.mjs';
import {withVerifiedNeighbourhoodStorefront} from '../src/games/tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import {pointInUrbanBounds} from '../src/games/tiranastreets/shared/urbanBounds.mjs';
import {facadeEdges,segmentDistance} from '../src/games/tirana-city-source/sourceCore.mjs';
import {bounds,inside,nearestPoint,spatialIndex} from '../src/games/tirana-city-completion/placementCore.mjs';

// Keep the pinned arterial run reproducible. The optional second pass
// accepts named POIs on local streets after reserving the original bays.
const local=process.argv[2]==='--neighbourhood';
async function pinnedSource(){
 const dir=resolve(process.argv[2]||'assets-source/tirana-urban');
 const sha=v=>createHash('sha256').update(v).digest('hex');
 const manifest=JSON.parse(await readFile(join(dir,'source.osm.json.gz.parts.json'),'utf8'));
 const packed=Buffer.concat(await Promise.all(manifest.parts.map(async x=>{
  if(!/^source\.osm\.json\.gz\.\d{3}$/.test(x.file))throw Error('Unexpected source file');
  const b=await readFile(join(dir,x.file));if(b.length!==x.bytes||sha(b)!==x.sha256)throw Error('Source part mismatch');
  return b;
 })));
 if(packed.length!==manifest.bytes||sha(packed)!==manifest.sha256)throw Error('OSM snapshot mismatch');
 return {elements:JSON.parse(gunzipSync(packed)).elements,sha256:manifest.sha256};
}
const manifest=local?JSON.parse(await readFile(process.argv[3],'utf8')):await pinnedSource();
const {elements}=manifest;
const nodes=new Map(elements.filter(e=>e.type==='node').map(o=>[o.id,o]));
const project=({lat,lon})=>[(lon-WORLD.origin[1])*111320*Math.cos(WORLD.origin[0]*Math.PI/180),(WORLD.origin[0]-lat)*111320];
const central=boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]);
const existing=[...central,...reviewedPetroFrontage(WORLD,central),...NEIGHBOURHOOD.storefronts.map(withVerifiedNeighbourhoodStorefront),...EAST.storefronts,...BUSINESS_SIGNS];
const reserved=new Set();
if(local){
 const {ARTERIAL_FRONTAGES}=await import('../src/games/tirana-street-life/arterialFrontageData.mjs');
 const {REVIEWED_MYSLYM_FRONTAGE_HOSTS}=await import('../src/games/tirana-street-life/reviewedMyslymFronts.mjs');
 const {AGED_HOUSING_IDS}=await import('../src/games/tirana-city-source/housingRegistry.mjs');
 const {COMPLETED_BUILDING_IDS}=await import('../src/games/tirana-city-completion/buildingRegistry.mjs');
 const {resolveNativeLandmarks}=await import('../src/games/tirana-landmarks/nativeLocations.mjs');
 for(const id of [...REVIEWED_MYSLYM_FRONTAGE_HOSTS,...AGED_HOUSING_IDS,...COMPLETED_BUILDING_IDS,
  ...resolveNativeLandmarks(WORLD).landmarks.map(l=>l.buildingId)])reserved.add(String(id));
 existing.push(...ARTERIAL_FRONTAGES);
}
const sourceId=s=>s.source?.match(/openstreetmap\.org\/((?:node|way|relation)\/\d+)$/)?.[1]??s.id?.match(/^(?:node|way|relation)\/\d+/)?.[0];
const owned=new Set(existing.map(sourceId).filter(Boolean));
const occupied=existing.filter(s=>Number.isFinite(s.x)&&Number.isFinite(s.z));
const occupiedNear=spatialIndex(occupied,s=>[s.x,s.z,s.x,s.z],32);
const ownersByHost=new Map();
for(const s of occupied){
 if(!s.buildingId)continue;
 const id=String(s.buildingId);
 if(!ownersByHost.has(id))ownersByHost.set(id,[]);
 ownersByHost.get(id).push(s);
}
const newSiteCells=new Map();
const cell=(x,z)=>[Math.floor(x/24),Math.floor(z/24)];
const newSitesNear=(x,z)=>{
 const [i,j]=cell(x,z),out=[];
 for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)out.push(...(newSiteCells.get(a+':'+b)||[]));
 return out;
};
const buildings=WORLD.buildings.filter(b=>!b.parentBuildingId&&!b.part&&b.p?.length>=3&&b.p.flat().every(Number.isFinite));
const bySource=new Map(buildings.map(b=>[sourceId(b),b]).filter(([id])=>id));
const buildingsNear=spatialIndex(buildings,b=>bounds(b.p),48);
const roads=WORLD.roads.filter(r=>!r.bridge&&!r.tunnel&&!r.walk&&Number.isFinite(r.w)&&!(r.layer>0));
const isMain=r=>!!r.name&&(['primary','secondary','tertiary','trunk'].includes(r.highway)||(!r.highway&&r.w>=7.4));
const canFace=r=>r.name&&(isMain(r)||(!r.highway||['residential','living_street','unclassified'].includes(r.highway)));
const roadsNear=spatialIndex(roads,r=>bounds([r.a,r.b]),55);
const bannedBuildings=new Set(['church','cathedral','mosque','worship','university','school','kindergarten','hospital','industrial','construction','roof','warehouse','garage','parking','house','detached','residential']);
const allowedShop=new Set(('bakery pastry deli dairy cheese confectionery convenience supermarket greengrocer grocery clothes shoes beauty hairdresser barber mobile_phone telecommunication electronics computer electrical lighting appliance furniture hardware chemist optician florist gift jewelry books stationery bicycle sports toys newsagent computer copyshop butcher seafood laundry dry_cleaning florist houseware alcohol variety_store general car motorcycle car_parts interior_decoration tattoo bathroom_furnishing hardware lighting bed water locksmith art music medical_supply shoe_repair second_hand watches paint fashion_accessories wholesale repair').split(' '));
const allowedAmenity=new Set('cafe restaurant fast_food ice_cream bar pub pharmacy money_transfer bureau_de_change car_rental'.split(' '));
const food=new Set('cafe restaurant fast_food ice_cream bar pub'.split(' '));
const kinds=new Set(['retail','supermarket']);
const nearest=(s,t)=>Math.hypot(s[0]-t[0],s[1]-t[1]);
const normalized=s=>(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const knownShopKeys=new Set();
const mounted=[],pending=[];
const totals={mappedCandidates:0,existingOwner:0,missingHost:0,ineligibleHost:0,noClearArterialBay:0,nearDuplicate:0,mounted:0};
if(local)totals.unnamed=0;
const signature=(name,category)=>normalized(name)||category;
function anchorFor(e){
 if(e.type==='node'&&Number.isFinite(e.lat)&&Number.isFinite(e.lon))return project(e);
 if(e.type==='way'&&e.nodes?.length>=4&&e.nodes[0]===e.nodes.at(-1)&&e.nodes.every(id=>nodes.has(id))){
  const ring=e.nodes.slice(0,-1).map(id=>project(nodes.get(id)));
  return ring.reduce((a,p)=>[a[0]+p[0]/ring.length,a[1]+p[1]/ring.length],[0,0]);
 }
 const b=bySource.get(e.type+'/'+e.id);
 if(b)return b.p.reduce((a,p)=>[a[0]+p[0]/b.p.length,a[1]+p[1]/b.p.length],[0,0]);
 return null;
}
for(const e of elements){
 const t=e.tags??{},id=e.type+'/'+e.id;
 if(t.disused==='yes'||t.abandoned==='yes'||t.shop==='vacant'||t.location==='underground'||t.indoor==='yes'||t.access==='private'||
  t.layer&&Number(t.layer)!==0||t.level&&!['0','ground','G'].includes(t.level))continue;
 const category=allowedShop.has(t.shop)?t.shop:allowedAmenity.has(t.amenity)?t.amenity:kinds.has(t.building)?'retail':null;
 if(!category)continue;
 const p=anchorFor(e);
 if(!p||!pointInUrbanBounds({x:p[0],z:p[1]},4))continue;
 totals.mappedCandidates++;
 if(owned.has(id)){totals.existingOwner++;continue;}
 const n=t.name?.trim(),name=n&&n.length<=85&&!/[\u0000-\u001f]/.test(n)?n:null;
 if(local&&!name){totals.unnamed++;continue;}
 pending.push({id,p,category,name,building:kinds.has(t.building),version:e.version});
}
pending.sort((a,b)=>Number(!!b.name)-Number(!!a.name)||Number(a.building)-Number(b.building)||a.id.localeCompare(b.id,'en'));
const assignedByHost=new Map();
const round=n=>+n.toFixed(3);
for(const item of pending){
 const {p,category,name,id,building}=item;
 const exact=bySource.get(id);
 const contains=exact?[exact]:buildingsNear(...p,1).filter(b=>inside(...p,b.p,b.holes||[]));
 if(contains.length!==1){totals.missingHost++;continue;}
 const b=contains[0],bid=String(b.id),keys=assignedByHost.get(bid)||[];
 if(local&&(reserved.has(bid)||b.tags?.historic||b.tags?.religion||b.tags?.military||
    ['house','detached','semidetached_house','villa','terrace'].includes(b.tags?.building))){
   totals.ineligibleHost++;continue;
 }
 if(b.h<3.05||b.special||b.source&&!b.source.includes('openstreetmap.org')||REFERENCE_BUILDINGS[bid]||b.minHeight>.3||bannedBuildings.has(b.tags?.building)||keys.length>=3){
  totals.ineligibleHost++;continue;
 }
 // The building-tag-only pass (rather than tenant POI) never supplements a
 // building with an existing storefront; neither claims signs at a different shop.
 const sameBuilding=ownersByHost.get(bid)||[];
 if((building||!name)&&sameBuilding.some(s=>building||signature(s.name,s.kind)===signature(name,category)||Math.hypot(s.x-p[0],s.z-p[1])<7)){
  totals.nearDuplicate++;continue;
 }
 if(name&&[...occupiedNear(...p,20),...newSitesNear(...p)].some(s=>normalized(s.name)===normalized(name)&&Math.hypot(s.x-p[0],s.z-p[1])<18)){
  totals.nearDuplicate++;continue;
 }
 const candidates=[];
 const edges=facadeEdges(b.p);
 const entrance=local&&edges.reduce((a,e)=>!a||e.length>a.length?e:a,null);
 for(const edge of edges){
  if(edge.length<3.0||(!exact&&segmentDistance(...p,edge.a,edge.b)>(name?10:8)))continue;
  const width=Math.min(category==='retail'?5.0:4.15,edge.length-.44);
  if(width<2.55)continue;
  const offset=(p[0]-edge.a[0])*edge.ux+(p[1]-edge.a[1])*edge.uz;
  const u=Math.max(width/2+.22,Math.min(edge.length-width/2-.22,offset));
  // Keep the existing centre door on the longest facade accessible.
  if(edge===entrance&&edge.length>5&&Math.abs(u-edge.length/2)<width/2+1.6)continue;
  const x=edge.a[0]+edge.ux*u+edge.nx*.13,z=edge.a[1]+edge.uz*u+edge.nz*.13;
  if(!pointInUrbanBounds({x,z},4))continue;
  const near=roadsNear(x,z,37);
  const closeMain=near.filter(r=>isMain(r)&&segmentDistance(x,z,r.a,r.b)<r.w/2+22);
  if(!local&&!closeMain.length)continue;
  const fronts=near.filter(canFace).map(r=>{
   const d=segmentDistance(x,z,r.a,r.b),ahead=segmentDistance(x+edge.nx*2,z+edge.nz*2,r.a,r.b);
   return {r,d,ahead,verge:d-r.w/2};
  }).filter(q=>q.verge>=1.15&&q.verge<=18&&q.ahead<q.d-.90);
  // Only the original arterial sample requires a major junction for side streets.
  const approach=fronts.filter(q=>local?(!['private','no'].includes(q.r.access??q.r.tags?.access)):isMain(q.r)||closeMain.some(r=>r.name!==q.r.name&&
    [q.r.a,q.r.b].some(e=>segmentDistance(...e,r.a,r.b)<1.8&&nearest([x,z],e)<21)))
   .sort((a,c)=>(a.verge+Number(!isMain(a.r))*2)-(c.verge+Number(!isMain(c.r))*2))[0];
  if(!approach)continue;
  const nearBuildings=buildingsNear(x,z,22);
  const faceClear=[-.48,-.24,0,.24,.48].every(t=>{
   const xx=x+edge.ux*width*t+edge.nx*.38,zz=z+edge.uz*width*t+edge.nz*.38;
   return !near.some(r=>segmentDistance(xx,zz,r.a,r.b)<r.w/2+.58)&&
      !nearBuildings.some(o=>o!==b&&inside(xx,zz,o.p,o.holes||[]));
  });
  if(!faceClear)continue;
  const curb=nearestPoint([x,z],approach.r.a,approach.r.b);
  // Reject a facade facing a main road through another mapped footprint.
  let clear=true;
  for(let t=.09;t<.87;t+=.09){
   const xx=x+(curb[0]-x)*t,zz=z+(curb[1]-z)*t;
   if(nearBuildings.some(o=>inside(xx,zz,o.p,o.holes||[]))){clear=false;break;}
  }
  if(!clear)continue;
  const conflict=s=>{
   const dx=s.x-x,dz=s.z-z;
   if(Math.hypot(dx,dz)<2.35)return true;
   if(Math.abs(dx*edge.nx+dz*edge.nz)>1.5||Math.cos((s.yaw??edge.yaw)-edge.yaw)<.86)return false;
   return Math.abs(dx*edge.ux+dz*edge.uz)<(width+Math.min(s.width||4,9))/2+.45;
  };
  if([...occupiedNear(x,z,11),...newSitesNear(x,z)].some(conflict))continue;
  const corner=near.some(r=>canFace(r)&&r.name!==approach.r.name&&
   [r.a,r.b].some(e=>nearest(e,[x,z])<17&&segmentDistance(...e,approach.r.a,approach.r.b)<1.8));
  candidates.push({x,z,width,yaw:edge.yaw,street:approach.r.name,corner,score:nearest([x,z],p)+approach.verge*.46});
 }
 const winner=candidates.sort((a,b)=>a.score-b.score||Number(b.corner)-Number(a.corner))[0];
 if(!winner){totals.noClearArterialBay++;continue;}
 const site={version:item.version,anchor:p.map(round),id:(local?'district/':'arterial/')+id,buildingId:bid,name,kind:category,food:food.has(category),x:round(winner.x),z:round(winner.z),
   width:round(winner.width),yaw:round(winner.yaw),street:winner.street,corner:winner.corner,
   source:'https://www.openstreetmap.org/'+id,hostSource:b.source||null,placement:'Approximate street-facing wall; not surveyed hardware or entry'};
 if(knownShopKeys.has(id))throw Error('Duplicate source');
 knownShopKeys.add(id);mounted.push(site);keys.push(site);assignedByHost.set(bid,keys);totals.mounted++;
 const key=cell(site.x,site.z).join(':');
 if(!newSiteCells.has(key))newSiteCells.set(key,[]);
 newSiteCells.get(key).push(site);
}
const summary={...totals,named:mounted.filter(s=>!!s.name).length,corners:mounted.filter(s=>s.corner).length,
 streets:new Set(mounted.map(s=>s.street)).size,cells:new Set(mounted.map(s=>Math.floor(s.x/500)+':'+Math.floor(s.z/500))).size,
 archiveSha256:manifest.sha256,attribution:'© OpenStreetMap contributors',license:'ODbL-1.0'};
if(local){
 if(!mounted.length||!manifest.timestamp)throw Error('Expected a versioned extract and mounted frontages');
 const rows=mounted.map(s=>JSON.stringify([s.id.split('/').at(-1),s.version,...s.anchor,s.buildingId,s.name,s.kind,
   +s.food,s.x,s.z,s.width,s.yaw,s.street,+s.corner]));
 const header='// © OpenStreetMap contributors, ODbL 1.0. Estimated display sites.\n'+
  '// Generated by build-tirana-arterial-frontages.mjs --neighbourhood.\n'+
  '// Node, version, source X/Z, host, name, type, food, display X/Z, width, yaw, street, corner.\n';
 await writeFile(new URL('../src/games/tirana-street-life/districtShopData.mjs',import.meta.url),header+
  'export const DISTRICT_SOURCE='+JSON.stringify({timestamp:manifest.timestamp,sha256:manifest.sha256})+';\n'+
  'export const DISTRICT_SHOPS=[\n'+rows.join(',\n')+'\n];\n');
}else{
 const path=new URL('../src/games/tirana-street-life/arterialFrontageData.mjs',import.meta.url);
 const shards=Array.from({length:8},()=>[]);
 for(const s of mounted)shards[Number(s.source.split('/').at(-1))%shards.length].push(s);
 const files=shards.map((_,i)=>'arterialFrontageData0'+i+'.mjs');
 await Promise.all(files.map((file,i)=>writeFile(new URL(file,path),'// Generated from ODbL OpenStreetMap data.\nexport const records=[\n'+shards[i].map(s=>JSON.stringify([s.id.slice(9),s.buildingId,s.name,s.kind,Number(s.food),s.x,s.z,s.width,s.yaw,s.street,Number(s.corner),s.hostSource?.split('openstreetmap.org/')[1]||null])).join(',\n')+'\n];\n')));
 await writeFile(path,'// Generated; see build-tirana-arterial-frontages.mjs. ODbL-1.0.\n'+
  files.map((file,i)=>"import {records as s"+i+"} from './"+file+"';").join('\n')+'\n'+
  'export const ARTERIAL_FRONTAGE_SUMMARY='+JSON.stringify(summary)+';\n'+
  'export const ARTERIAL_FRONTAGES=['+files.map((_,i)=>'...s'+i).join(',')+
  '].map(([sourceId,buildingId,name,kind,food,x,z,width,yaw,street,corner,hostId])=>({id:"arterial/"+sourceId,buildingId,name,kind,food:!!food,x,z,width,yaw,street,corner:!!corner,source:"https://www.openstreetmap.org/"+sourceId,hostSource:hostId?"https://www.openstreetmap.org/"+hostId:null,placement:"Approximate street-facing wall; not surveyed hardware or entry"}));\n'+
  'export const ARTERIAL_FRONTAGE_HOSTS=new Set(ARTERIAL_FRONTAGES.map(s=>s.buildingId));\n');
}
console.log(summary);
