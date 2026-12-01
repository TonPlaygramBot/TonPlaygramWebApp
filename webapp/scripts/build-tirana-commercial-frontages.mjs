// Expand less-covered commercial categories from the pinned ODbL source,
// not current occupancy or a surveyed building facade. No network requests.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {WORLD} from '../src/games/tiranastreets/shared/world.mjs';
import {resolvePlaces,facadeEdges,segmentDistance} from '../src/games/tirana-city-source/sourceCore.mjs';
import {BUSINESS_SIGNS} from '../src/games/tirana-city-source/businessSignRegistry.mjs';
import {REFERENCE_BUILDINGS} from '../src/games/tirana-city-source/profiles.mjs';
import {STREET_LIFE} from '../src/games/tirana-street-life/registry.mjs';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
const input=resolve(process.argv[2]||'../assets-source/tirana-urban');
const manifest=JSON.parse(await readFile(join(input,'source.osm.json.gz.parts.json'),'utf8'));
const sha=v=>createHash('sha256').update(v).digest('hex');
const parts=await Promise.all(manifest.parts.map(async p=>{
  if(!/^source\.osm\.json\.gz\.\d{3}$/.test(p.file))throw Error('Unexpected source part name');
  const data=await readFile(join(input,p.file));
  if(data.length!==p.bytes||sha(data)!==p.sha256)throw Error('Source part mismatch');
  return data;
}));
const packed=Buffer.concat(parts);
if(packed.length!==manifest.bytes||sha(packed)!==manifest.sha256)throw Error('OSM snapshot mismatch');
const raw=JSON.parse(gunzipSync(packed));
const project=({lat,lon})=>[(lon-WORLD.origin[1])*111320*Math.cos(WORLD.origin[0]*Math.PI/180),(WORLD.origin[0]-lat)*111320];
const nodes=new Map(raw.elements.filter(e=>e.type==='node').map(e=>[e.id,e]));
const modes={
  cafe:'cafe',restaurant:'restaurant',pharmacy:'pharmacy',bakery:'bakery',
  hairdresser:'hairdresser',supermarket:'supermarket',convenience:'convenience',
  mobile_phone:'mobile_phone',kiosk:'kiosk',car_wash:'car_wash'
};
const occupied=new Set([...STREET_LIFE.storefronts,...NEIGHBOURHOOD.storefronts,...BUSINESS_SIGNS].map(p=>String(p.buildingId)));
const namedRoads=WORLD.roads.filter(r=>r.name&&!r.walk&&!r.tunnel&&r.w>=4);
const buildings=WORLD.buildings.filter(b=>!b.special&&!b.parentBuildingId&&!REFERENCE_BUILDINGS[b.id]&&b.h>=2.65);
const byId=new Map(buildings.map(b=>[String(b.id),b]));
const aggregate=Object.create(null),sites=[];
const places=raw.elements.flatMap(e=>{
 const t=e.tags??{},category=[t.shop,t.amenity].find(k=>Object.hasOwn(modes,k));
 if(!category)return [];
 const count=aggregate[category]??={source:0,named:0,mounted:0};
 count.source++;
 // A brand by itself does not establish the name of that branch.
 const name=t.name?.trim();
 if(!name||name.length>72||/[\u0000-\u001f]/.test(name))return [];
 count.named++;
 if(e.type==='node' && Number.isFinite(e.lat)&&Number.isFinite(e.lon))return [{id:'node/'+e.id,p:project(e),tags:{name},category}];
 if(e.type==='way'&&e.nodes?.length>3&&e.nodes.every(id=>nodes.has(id)))return [{id:'way/'+e.id,p:e.nodes.map(id=>project(nodes.get(id))),tags:{name},category}];
 return [];
});
// High-demand types first. At most one new full fascia per otherwise unowned
// building, and no cap by name: a chain can have several mapped addresses.
const priority=['car_wash','kiosk','mobile_phone','pharmacy','bakery','hairdresser','cafe','restaurant','supermarket','convenience'];
const {sites:matched}=resolvePlaces({...WORLD,buildings},{places});
matched.sort((a,b)=>priority.indexOf(a.category)-priority.indexOf(b.category)||a.id.localeCompare(b.id));
for(const p of matched){
 if(aggregate[p.category].mounted>=30||occupied.has(p.buildingId)||!['unique-containing-footprint','source-building-id'].includes(p.match))continue;
 const b=byId.get(p.buildingId);
 // Reject a storefront at an institution or private/industrial compound.
 if(['church','school','hospital','industrial','construction','university','cathedral','government','mosque','warehouse'].includes(b?.tags?.building))continue;
 const anchor=p.anchor;
 const edges=facadeEdges(p.footprint).filter(e=>e.length>=3.4)
  ;
 const e=(anchor?edges.sort((a,b)=>segmentDistance(...anchor,a.a,a.b)-segmentDistance(...anchor,b.a,b.b))[0]:edges.find(e=>namedRoads.some(r=>segmentDistance(e.x,e.z,r.a,r.b)<18&&segmentDistance(e.x+2*e.nx,e.z+2*e.nz,r.a,r.b)<segmentDistance(e.x,e.z,r.a,r.b)-.7)));
 if(!e||(anchor&&segmentDistance(...anchor,e.a,e.b)>7))continue;
 if(b.h<3.45&&!['kiosk','car_wash'].includes(p.category))continue;
 const x=e.x+e.nx*.17,z=e.z+e.nz*.17;
 const street=namedRoads.map(r=>({r,range:segmentDistance(x,z,r.a,r.b),front:segmentDistance(x+2*e.nx,z+2*e.nz,r.a,r.b)}))
   .filter(d=>d.range<(p.category==='car_wash'?33:19) && d.range>d.r.w/2+.9 && d.front<d.range-.7).sort((a,b)=>a.range-b.range)[0]?.r;
 if(!street)continue;
 const width=Math.min(p.category==='car_wash'?5.2:p.category==='kiosk'?2.9:4.8,e.length*.69);
 if(width<2.12)continue;
 sites.push({id:'commercial-frontage/'+p.sourceId,buildingId:p.buildingId,name:p.name,
  kind:modes[p.category],shop:p.category,x:Math.round(x*1000)/1000,z:Math.round(z*1000)/1000,
  yaw:e.yaw,width,street:street.name,point:p.anchor??[e.x,e.z],hostHeight:b.h,terrace:false,source:p.source,
  placementAccuracy:'Named mapped POI inside a unique footprint; public frontage is an original approximation'});
 occupied.add(p.buildingId);aggregate[p.category].mounted++;
}
const output=new URL('../src/games/tirana-street-life/additionalCommercialFrontages.mjs',import.meta.url);
const metadata={archiveSha256:manifest.sha256,source:'Retained OSM snapshot',attribution:'© OpenStreetMap contributors',license:'ODbL-1.0',coverage:aggregate};
await writeFile(output,'// Generated by build-tirana-commercial-frontages.mjs. Do not edit manually.\nexport const COMMERCIAL_FRONTAGE_SOURCE='+JSON.stringify(metadata,null,2)+';\nexport const ADDITIONAL_COMMERCIAL_FRONTAGES='+JSON.stringify(sites,null,2)+';\n');
console.log(JSON.stringify(aggregate,null,2));
