// Offline only. Keep source positions and estimated exterior mounts separate.
import {readFileSync, writeFileSync} from 'node:fs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {BUSINESS_SITES} from '../../src/games/tirana-city-source/businessSites.mjs';
import {facadeEdges} from '../../src/games/tirana-city-source/sourceCore.mjs';
import {CITY_SOURCE} from '../../src/games/tirana-city-source/sourceData.mjs';
import {REFERENCE_BUILDINGS} from '../../src/games/tirana-city-source/profiles.mjs';
import {bounds,inside,nearestPoint,spatialIndex,distance} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {STREET_LIFE} from '../../src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../../src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../../src/games/tirana-street-life/districtShops.mjs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {EAST} from '../../src/games/tirana-east/data.mjs';

const rows=JSON.parse(readFileSync(process.argv[2],'utf8'));
const buildings=spatialIndex(WORLD.buildings.filter(b=>!b.parentBuildingId),b=>bounds(b.p));
const roads=spatialIndex(WORLD.roads.filter(r=>!r.bridge&&!r.tunnel),r=>bounds([r.a,r.b]));
const tenants=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...ARTERIAL_FRONTAGES,
 ...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts,...EAST.storefronts];
const old=new Map(BUSINESS_SITES.sites.filter(s=>s.category==='bank').map(s=>[s.sourceId,s]));
const corrected=[],terminals=[],places=[];
const reserved=new Set(['node/4568853152','node/4405609589','node/9124938863','node/11386381422','way/236566880']);
const moneyServices=/^(Western Union|MoneyGram|Fondacioni Besa|Iute( ?Credit)?|AK Invest)$/i;
const distanceTo=(x,z,p)=>Math.hypot(p[0]-x,p[1]-z);
const clear=(x,z,r,host)=>!buildings(x,z,r).some(b=>b!==host&&(
 inside(x,z,b.p,b.holes)||b.p.some((p,i)=>distance([x,z],p,b.p[(i+1)%b.p.length])<r)))&&
 !roads(x,z,20).some(s=>distance([x,z],s.a,s.b)<s.w/2+r);
function mount(site,host,atm){
 const {x,z,id}=site;
 if(!host||host.special||host.h<2.9||REFERENCE_BUILDINGS[host.id])return;
 const saved=old.get(id);
 if(saved&&saved.buildingId!==host.id)return;
 const candidates=[];
 for(const e of facadeEdges(host.p)){
  const width=atm ? .82 : Math.min(5.2,e.length-.64);
  if(e.length<width+.4||width<(atm ? .8 : 2.25))continue;
  const margin=width/2+.2;
  const along=Math.max(margin,Math.min(e.length-margin,(x-e.a[0])*e.ux+(z-e.a[1])*e.uz));
  const a=e.a[0]+along*e.ux,b=e.a[1]+along*e.uz,offset=Math.hypot(a-x,b-z);
  if(offset>(atm?1.2:8)||saved&&offset>=Math.hypot(x-saved.x,z-saved.z))continue;
  // The wall must face a public street or footpath, with space for access.
  const forward=roads(a,b,32).some(r=>{
   const q=nearestPoint([a,b],r.a,r.b);
   return (r.name||r.walk)&&distanceTo(a,b,q)<32&&(q[0]-a)*e.nx+(q[1]-b)*e.nz>1;
  });
  if(!forward)continue;
  const across=(s)=>Math.abs((s.x-a)*e.ux+(s.z-b)*e.uz);
  const conflicts=(s)=>Math.abs((s.x-a)*e.nx+(s.z-b)*e.nz)<1.55&&across(s)<width/2+(s.width||4.8)/2+.24;
  if(tenants.some(conflicts)||corrected.some(conflicts)||terminals.some(conflicts)||
    BUSINESS_SITES.sites.some(s=>s.sourceId!==id&&!corrected.some(v=>v.id===s.sourceId)&&conflicts(s)))continue;
  if(atm&&CITY_SOURCE.entrances.some(s=>distanceTo(a,b,s.p)<1.7))continue;
  if(atm&&!clear(a+.85*e.nx,b+.85*e.nz,.55,host))continue;
  // A strip of overlapping discs covers the entire width of the fitting.
  const samples=Math.ceil(width/.18);
  let blocked=false;
  for(let j=0;j<=samples;j++){
   const u=width*(j/samples-.5);
   if(!clear(a+e.ux*u+e.nx*.12,b+e.uz*u+e.nz*.12,.2,host)){blocked=true;break;}
  }
  if(!blocked)candidates.push({id,buildingId:host.id,x:a,z:b,yaw:e.yaw,width,offset});
 }
 return candidates.sort((a,b)=>a.offset-b.offset)[0];
}
for(const [id,version,x,z,t] of rows){
 const name=t.name||t.brand||t.operator||'';
 const category=t.amenity==='atm'?'atm':!t.amenity?'facility':id==='way/236566880'?'central':
  moneyServices.test(name)?'finance':'bank';
 const hosts=buildings(x,z,2).filter(b=>inside(x,z,b.p,b.holes)||id==='way/'+b.id);
 const site={id,version,x,z,name,category};
 if(t.atm==='yes'&&category!=='atm')site.atm=true;
 if(t.level)site.level=t.level;
 if(t.branch)site.branch=t.branch;
 if(t['addr:street'])site.street=[t['addr:street'],t['addr:housenumber']].filter(Boolean).join(' ');
 if(hosts.length===1)site.buildingId=hosts[0].id;
 places.push(site);
}
// First resolve existing signs on long walls, then use remaining room for
// new signs. A separately surveyed terminal is never inferred from atm=yes.
for(const phase of ['old','new','atm'])for(const s of places){
 if(reserved.has(s.id)||!s.id.startsWith('node/')||Number(s.level||0)!==0)continue;
 const atm=s.category==='atm',prior=old.get(s.id);
 if(phase!==(atm?'atm':prior?'old':'new')||!atm&&s.category!=='bank')continue;
 let host=buildings(s.x,s.z,2).find(b=>b.id===s.buildingId);
 if(atm&&!host){
  // Some OSM machines are nodes in the outside wall itself. Never attach
  // to a building across a gap or at an ambiguous party wall.
  const onWall=buildings(s.x,s.z,.08).filter(b=>b.p.some((a,i)=>distance([s.x,s.z],a,b.p[(i+1)%b.p.length])<.08));
  if(onWall.length===1)host=onWall[0];
 }
 const result=mount(s,host,atm);
 if(result)(atm?terminals:corrected).push(result);
}
const out=new URL('../../src/games/tirana-city-source/bankServiceData.mjs',import.meta.url);
const format=(name,records)=>'export const '+name+'=[\n'+records.map(r=>' '+JSON.stringify(r)).join(',\n')+'\n];\n';
const text='// Generated by compileBankServices.mjs. © OpenStreetMap contributors, ODbL-1.0.\n'+
 format('BANK_SERVICES',places)+format('BANK_MOUNTS',corrected)+format('ATM_MOUNTS',terminals);
if(process.argv.includes('--write'))writeFileSync(out,text);
else if(readFileSync(out,'utf8')!==text)throw Error('Bank services differ from the checked-in snapshot');
console.log('Services',Object.fromEntries(Object.entries(Object.groupBy(places,s=>s.category)).map(([k,v])=>[k,v.length])),
 'mounted',corrected.length,'new',corrected.filter(s=>!old.has(s.id)).map(s=>s.id),'ATMs',terminals.length);
