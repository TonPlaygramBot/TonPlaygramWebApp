// Expand less-covered commercial categories from the pinned ODbL source,
// not current occupancy or a surveyed building facade. No network requests.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {WORLD} from '../src/games/tiranastreets/shared/world.mjs';
import {facadeEdges,segmentDistance} from '../src/games/tirana-city-source/sourceCore.mjs';
import {BUSINESS_SIGNS} from '../src/games/tirana-city-source/businessSignRegistry.mjs';
import {REFERENCE_BUILDINGS} from '../src/games/tirana-city-source/profiles.mjs';
import {STREET_LIFE} from '../src/games/tirana-street-life/registry.mjs';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {spatialIndex,bounds as polygonBounds,inside} from '../src/games/tirana-city-completion/placementCore.mjs';
import {pointInUrbanBounds} from '../src/games/tiranastreets/shared/urbanBounds.mjs';
import {CITY_PLACES} from '../src/games/tirana-city-source/registry.mjs';
import {boulevardStorefronts} from '../src/games/tirana-street-life/boulevardBusinesses.mjs';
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

const shopTypes=new Set(('bakery hairdresser barber supermarket convenience mobile_phone kiosk car_wash clothes shoes butcher greengrocer beverages coffee pastry confectionery florist electronics computer optician hardware doityourself furniture gift jewelry stationery books toys bicycle beauty deli pet laundry dry_cleaning newsagent copyshop sports variety_store general seafood bag tailor car_repair tyres car parts cosmetics tobacco travel_agency mall department_store cheese chocolate seafood'.split(' ')));
const amenities=new Set('cafe restaurant fast_food bar pub ice_cream pharmacy bank bureau_de_change townhall clinic doctors dentist veterinary post_office library cinema theatre marketplace car_wash'.split(' '));
const tourism=new Set(['hotel','hostel','guest_house']);
const office=new Set(['government','insurance','estate_agent','travel_agent','telecommunication']);
const extraShop=new Set('telecommunication car_parts photo chemist appliance electrical perfumery houseware interior_decoration video_games paint motorcycle motorcycle_repair fashion_accessories watches dairy baby_goods garden_centre second_hand shoe_repair grocery camera medical_supply musical_instrument flooring art antiques pottery'.split(' '));
const extraAmenity=new Set('driving_school money_transfer car_rental community_centre arts_centre language_school food_court bicycle_rental motorcycle_rental coworking_space music_school'.split(' '));
const extraOffice=new Set('company water_utility energy_supplier notary lawyer it architecture accountant logistics courier graphic_design healthcare'.split(' '));
const extraCraft=new Set('electronics_repair shoemaker signmaker photographer tailor carpenter key_cutter watchmaker'.split(' '));
const extraLeisure=new Set('fitness_centre sports_centre sports_hall'.split(' '));
const existing=[...boulevardStorefronts(STREET_LIFE.storefronts),...NEIGHBOURHOOD.storefronts,...BUSINESS_SIGNS];
const idFrom=s=>s.source?.match(/openstreetmap\.org\/(node|way|relation)\/\d+/)?.[0].split('org/')[1]??s.id?.match(/^(node|way|relation)\/\d+/)?.[0];
const knownIds=new Set([...existing.map(idFrom),...CITY_PLACES.sites.map(p=>p.sourceId)].filter(Boolean));
const civicHosts=new Set(CITY_PLACES.sites.map(p=>String(p.buildingId)));
const streetRoads=WORLD.roads.filter(r=>!r.tunnel&&!r.bridge&&Number.isFinite(r.w));
const indexRoads=spatialIndex(streetRoads,r=>polygonBounds([r.a,r.b]),48);
const filtered=WORLD.buildings.filter(b=>!b.parentBuildingId&&b.p?.length>=3&&b.p.flat().every(Number.isFinite));
const buildings=filtered.filter(b=>!b.special&&!REFERENCE_BUILDINGS[b.id]&&b.h>=2.65&&
 !['church','school','industrial','construction','university','cathedral','mosque','warehouse'].includes(b.tags?.building));
const byId=new Map(buildings.map(b=>[String(b.id),b]));
// Resolve against all footprints first. Never silently pick an unprotected
// building if the source point is also contained by a protected host.
const hosts=spatialIndex(filtered,b=>polygonBounds(b.p),42);
const reserved=new Map();
for(const p of existing){
 const id=String(p.buildingId);
 if(!byId.has(id)||!Number.isFinite(p.x)||!Number.isFinite(p.z))continue;
 if(!reserved.has(id))reserved.set(id,[]);
 reserved.get(id).push(p);
}
const aggregate=Object.create(null),sites=[],cells=new Map();
const canonical=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('sq');
const records=[],newCategories=[],held=[];
for(const e of raw.elements){
 const t=e.tags??{};
 const primary=shopTypes.has(t.shop)?t.shop:amenities.has(t.amenity)?t.amenity:tourism.has(t.tourism)?t.tourism:office.has(t.office)?'office_'+t.office:null;
 const category=primary??(extraShop.has(t.shop)?t.shop:extraAmenity.has(t.amenity)?t.amenity:
  extraOffice.has(t.office)?'office_'+t.office:extraCraft.has(t.craft)?'craft_'+t.craft:extraLeisure.has(t.leisure)?t.leisure:null);
 if(!category||t.disused==='yes'||t.abandoned==='yes'||t.shop==='vacant')continue;
 let anchor;
 if(e.type==='node'&&Number.isFinite(e.lat)&&Number.isFinite(e.lon))anchor=project(e);
 else if(e.type==='way'&&e.nodes?.length>3&&e.nodes.every(id=>nodes.has(id))){
  const ring=e.nodes[0]===e.nodes.at(-1)?e.nodes.slice(0,-1):e.nodes;
  anchor=ring.map(id=>project(nodes.get(id))).reduce((a,p)=>[a[0]+p[0]/ring.length,a[1]+p[1]/ring.length],[0,0]);
 }
 if(!anchor||!pointInUrbanBounds({x:anchor[0],z:anchor[1]},4))continue;
 const count=aggregate[category]??={source:0,named:0,existing:0,mounted:0,noHost:0,noFrontage:0,duplicate:0};
 count.source++;
 const name=t.name?.trim();
 if(!name||name.length>100||/[\u0000-\u001f]/.test(name))continue;
 count.named++;
 const id=e.type+'/'+e.id;
 if(knownIds.has(id)){count.existing++;continue;}
 if(t.location==='underground'||(Number.isFinite(Number(t.level))&&Number(t.level)!==0)){count.noFrontage++;continue;}
 (primary?records:newCategories).push({id,name,anchor,category,host:e.type==='way'?byId.get(String(e.id)):null});
}
const priority='kiosk car_wash mobile_phone pharmacy bakery hairdresser barber cafe restaurant supermarket convenience bank townhall'.split(' ');
const rank=k=>priority.includes(k)?priority.indexOf(k):priority.length;
records.sort((a,b)=>Number(!!b.host)-Number(!!a.host)||rank(a.category)-rank(b.category)||a.id.localeCompare(b.id,'en'));
const recoverySource={addedCategories:0,recoveredExistingCategories:0,adjacentMount:0};
const buildingDistance=(p,b)=>facadeEdges(b.p).reduce((d,e)=>Math.min(d,segmentDistance(p[0],p[1],e.a,e.b)),Infinity);
const normName=s=>canonical(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[^a-z0-9]/g,'');
const priorByName=new Map();
const mark=s=>{const n=normName(s.name||'');if(n&&Number.isFinite(s.x)&&Number.isFinite(s.z)){if(!priorByName.has(n))priorByName.set(n,[]);priorByName.get(n).push(s);}};
for(const prior of existing)mark(prior);
function mount(p,expanding=false){
 let placementMatch='mapped-building';
 const count=aggregate[p.category];
 const [px,pz]=p.anchor;
 let b=p.host,ambiguous=false;
 if(!b){
  const containing=hosts(px,pz).filter(c=>inside(px,pz,c.p,c.holes||[]));
  ambiguous=containing.length>0;
  if(containing.length===1)b=byId.get(String(containing[0].id));
 }
 if(!b&&!ambiguous&&expanding&&p.id.startsWith('node/')&&!['kiosk','car_wash','office_government','townhall','bank'].includes(p.category)){
  const candidates=hosts(px,pz,4).map(host=>({host,d:buildingDistance(p.anchor,host)})).sort((a,b)=>a.d-b.d);
  const closest=candidates[0];
  // Keep uncertainty explicit. Reject road-centre pins, corner ambiguity,
  // protected premises, and free-standing venue types.
  if(closest?.d<=2.8&&(candidates[1]?.d??Infinity)>closest.d+1.60&&
     !indexRoads(px,pz,12).some(r=>!r.walk&&segmentDistance(px,pz,r.a,r.b)<r.w/2+.3)){
   b=byId.get(String(closest.host.id));
   if(b)placementMatch='estimated-adjacent-footprint';
  }
 }
 if(!b){if(!expanding){held.push(p);return;}count.noHost++;return;}
 if(civicHosts.has(String(b.id))&&['office_government','townhall'].includes(p.category)){count.duplicate++;return;}
 if(expanding&&(priorByName.get(normName(p.name))||[]).some(q=>Math.hypot(q.x-px,q.z-pz)<20)){
  count.duplicate++;return;
 }
 const buildingId=String(b.id), previous=reserved.get(buildingId)||[];
 if(previous.some(q=>canonical(q.name)===canonical(p.name))){count.duplicate++;return;}
 const low=['kiosk','car_wash'].includes(p.category);
 if(b.h<3.45&&!low){count.noFrontage++;return;}
 const maxWidth=p.category==='car_wash'?5.2:p.category==='kiosk'?2.9:4.8;
 const choices=[];
 for(const e of facadeEdges(b.p)){
  const distance=segmentDistance(px,pz,e.a,e.b);
  if(e.length<2.55||(!p.host&&distance>(placementMatch==='estimated-adjacent-footprint'?4.5:p.category==='car_wash'?12:9)))continue;
  const centroidU=(px-e.a[0])*e.ux+(pz-e.a[1])*e.uz;
  const intervals=previous.flatMap(q=>{
   const dx=q.x-e.a[0],dz=q.z-e.a[1],normal=dx*e.nx+dz*e.nz;
   if(Math.abs(normal)>1.6||Math.cos(q.yaw-e.yaw)<.85)return [];
   const u=dx*e.ux+dz*e.uz,half=(q.width||5)/2+.27;
   return [[u-half,u+half]];
  }).sort((a,b)=>a[0]-b[0]);
  const gaps=[];let start=.22;
  for(const [l,r] of [...intervals,[e.length-.22,Infinity]]){
   if(l>start)gaps.push([start,Math.min(l,e.length-.22)]);
   start=Math.max(start,r);
  }
  for(const [l,r] of gaps){
   const width=Math.min(maxWidth,r-l);
   if(width<2.1)continue;
   const u=Math.max(l+width/2,Math.min(r-width/2,centroidU));
   const x=e.a[0]+e.ux*u+e.nx*.13,z=e.a[1]+e.uz*u+e.nz*.13;
   if(!pointInUrbanBounds({x,z},4))continue;
   if(hosts(x,z,5).some(other=>other!==b&&[-.40,0,.40].some(f=>
    inside(x+e.ux*width*f+e.nx*.35,z+e.uz*width*f+e.nz*.35,other.p,other.holes||[]))))continue;
   // Real approaches including neighborhood links and mapped pedestrian
   // streets, excluding lanes under the wall, bridges, and back-facing roads.
   const nearby=indexRoads(x,z,34);
   const street=nearby.map(r=>({r,d:segmentDistance(x,z,r.a,r.b),ahead:segmentDistance(x+2*e.nx,z+2*e.nz,r.a,r.b)}))
    .filter(({r,d,ahead})=>d>(r.walk?1.25:r.w/2+.65)&&d<(p.category==='car_wash'?32:r.walk?12:23)&&ahead<d-.55)
    .sort((a,b)=>(a.d+Number(!a.r.name)*3)-(b.d+Number(!b.r.name)*3))[0];
   if(!street)continue;
   // A real carriageway closer than the chosen approach vetoes the slot,
   // including oblique junctions; use a shallow frontage only.
   if(nearby.some(r=>!r.walk&&[-.46,0,.46].some(f=>segmentDistance(x+e.ux*width*f,z+e.uz*width*f,r.a,r.b)<r.w/2+.53)))continue;
   choices.push({x,z,yaw:e.yaw,width,street:street.r.name||null,score:distance+Math.abs(u-centroidU)*.70+street.d*.16-width*.14});
  }
 }
 const v=choices.sort((a,b)=>a.score-b.score)[0];
 if(!v){if(!expanding){held.push(p);return;}count.noFrontage++;return;}
 const round=x=>+x.toFixed(3);
 const site={id:'commercial-frontage/'+p.id,buildingId,name:p.name,kind:p.category,shop:p.category,
  x:round(v.x),z:round(v.z),yaw:round(v.yaw),width:round(v.width),...(v.street?{street:v.street}:{}),
  point:p.anchor.map(round),hostHeight:b.h,terrace:false,shallowMount:true,source:'https://www.openstreetmap.org/'+p.id,
  placementAccuracy:placementMatch==='mapped-building'?'Named OSM business with a unique mapped host; public frontage geometry is an original approximation':
   'Named OSM point within 2.8 m of a uniquely closest host; unverified exterior placement',
  ...(expanding?{placementMatch}: {})};
 sites.push(site);
 if(expanding){
  if(newCategoriesSet.has(p.id))recoverySource.addedCategories++;else recoverySource.recoveredExistingCategories++;
  if(placementMatch==='estimated-adjacent-footprint')recoverySource.adjacentMount++;
 }
 mark(site);
 previous.push(site);reserved.set(buildingId,previous);count.mounted++;
 const key=Math.floor(v.x/500)+','+Math.floor(v.z/500);
 cells.set(key,(cells.get(key)||0)+1);
}
const newCategoriesSet=new Set(newCategories.map(p=>p.id));
for(const p of records)mount(p);
for(const p of [...held,...newCategories])mount(p,true);
const output=new URL('../src/games/tirana-street-life/additionalCommercialFrontages.mjs',import.meta.url);
const sTotals=Object.values(aggregate).reduce((sum,c)=>Object.fromEntries(Object.keys(c).map(k=>[k,(sum[k]||0)+c[k]])),{});
const metadata={archiveSha256:manifest.sha256,source:'Retained OSM snapshot',attribution:'© OpenStreetMap contributors',license:'ODbL-1.0',
  existingMappedIds:knownIds.size,totals:sTotals,recovery:recoverySource,coveredGridCells:cells.size,coverage:Object.fromEntries(Object.entries(aggregate).sort())};
// Published as small stable shards so data changes are reviewable and no
// geography is fetched from the game client. Source ID determines shard only.
const buckets=Array.from({length:12},()=>[]);
for(const site of sites){
 const seed=Number(site.source.split('/').at(-1));
 buckets[seed%buckets.length].push(site);
}
const files=buckets.map((_,i)=>'commercialFrontagesData'+String(i).padStart(2,'0')+'.mjs');
await Promise.all(buckets.map((bucket,i)=>writeFile(new URL(files[i],output),
 '// Generated by build-tirana-commercial-frontages.mjs. Do not edit manually.\nexport const records=[\n'+bucket.map(s=>JSON.stringify(s)).join(',\n')+'\n];\n')));
const imports=files.map((f,i)=>`import {records as entries${i}} from './${f}';`);
await writeFile(output,'// Generated by build-tirana-commercial-frontages.mjs. Do not edit manually.\n'+imports.join('\n')+'\nexport const COMMERCIAL_FRONTAGE_SOURCE='+JSON.stringify(metadata,null,2)+';\nexport const ADDITIONAL_COMMERCIAL_FRONTAGES=['+files.map((_,i)=>'...entries'+i).join(',')+'];\n');
console.log(JSON.stringify(metadata,null,2));
