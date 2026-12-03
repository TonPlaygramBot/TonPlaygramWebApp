import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {resolve,join} from 'node:path';
import {WORLD} from '../src/games/tiranastreets/shared/world.mjs';
import {NEIGHBOURHOOD as N} from '../src/games/tirana-neighbourhood/data.mjs';
import {EAST as E} from '../src/games/tirana-east/data.mjs';
import {spatialIndex,bounds,nearestPoint} from '../src/games/tirana-city-completion/placementCore.mjs';
import {STREET_LIFE} from '../src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {BUSINESS_SIGNS} from '../src/games/tirana-city-source/businessSignRegistry.mjs';
import {boulevardStorefronts} from '../src/games/tirana-street-life/boulevardBusinesses.mjs';
import {reviewedPetroFrontage} from '../src/games/tirana-street-life/reviewedPetroFrontage.mjs';
import {MARKET_FRONTAGE_WIDTHS} from '../src/games/tirana-neighbourhood/marketFrontagesData.mjs';
import {KIT_IDS} from '../src/games/tirana-neighbourhood/assets.mjs';
import {pointInUrbanBounds} from '../src/games/tiranastreets/shared/urbanBounds.mjs';

const BASE='99250f3f90351cf81a7842584bd17100cc093a2f';
const DRAFT='86936db74f74cb76730de9995df6c6ed9adffad9';
// Scoped denominator: named source trunk/primary/secondary roads plus
// explicit project corridors. Listed priority names not found stay explicit.
const priorities=[
 'Bulevardi Dëshmorët e Kombit','Bulevardi Zogu i Parë','Bulevardi i Ri','Bulevardi Bajram Curri','Bulevardi Gjergj Fishta',
 'Rruga e Kavajës','Rruga e Durrësit','Rruga e Dibrës','Rruga e Elbasanit','Rruga Mine Peza','Rruga Bardhyl','Rruga Ali Demi',
 'Rruga Petro Nini Luarasi','Rruga Todi Shkurti','Rruga Vath Koreshi','Rruga Mihal Grameno','Rruga Qemal Stafa','Rruga Luigj Gurakuqi',
 'Rruga Hoxha Tahsim','Rruga Tefta Tashko Koço','Rruga Jul Variboba','Rruga Myslym Shyri','Rruga Pjetër Bogdani','Rruga Ismail Qemali',
 'Rruga Ibrahim Rugova','Rruga Abdyl Frashëri','Rruga Muhamet Gjollesha','Rruga Dritan Hoxha','Rruga Komuna e Parisit',
 'Rruga Teodor Keko','Rruga Faik Ballanca','Rruga Vangjel Noti','Rruga 5 Maji','Rruga Siri Kodra','Sheshi Karl Topia',
 'Sheshi Brryli','Rruga Murat Toptani','Rruga Liqeni i Thatë','Rruga Diga e Liqenit','Rruga Gjon Buzuku'
];
const norm=s=>(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
const P=new Map(priorities.map(n=>[norm(n),n]));
const major=new Set(['trunk','primary','secondary']);
const sourceId=s=>s.source?.match(/openstreetmap\.org\/((?:node|way|relation)\/\d+)$/)?.[1]??s.id?.match(/^(?:node|way|relation)\/\d+/)?.[0]??null;
const dir=resolve(process.argv[2]||'assets-source/tirana-urban');
const root=resolve(process.argv[3]||'docs');
const draft=JSON.parse(await readFile(resolve(process.argv[4]||'docs/tirana-arterial-26296-ledger-input.json'),'utf8'));
if(draft.commit!==DRAFT||draft.sites.length!==572)throw Error('Expected #26296 exact review export');
const sha=b=>createHash('sha256').update(b).digest('hex');
if(sha(JSON.stringify(draft.sites))!==draft.sitesSha256)throw Error('Draft export checksum mismatch');
const archived=JSON.parse(await readFile(join(dir,'source.osm.json.gz.parts.json'),'utf8'));
const files=await Promise.all(archived.parts.map(async f=>{
 if(!/^source\.osm\.json\.gz\.\d{3}$/.test(f.file))throw Error('Unexpected archive part');
 const b=await readFile(join(dir,f.file));if(b.length!==f.bytes||sha(b)!==f.sha256)throw Error('Snapshot part checksum mismatch');return b;
}));
const packed=Buffer.concat(files);if(sha(packed)!==archived.sha256)throw Error('Archive checksum mismatch');
const archive=JSON.parse(gunzipSync(packed));
const origin=WORLD.origin;
const project=({lat,lon})=>[(lon-origin[1])*111320*Math.cos(origin[0]*Math.PI/180),(origin[0]-lat)*111320];
const nodes=new Map(archive.elements.filter(e=>e.type==='node').map(e=>[e.id,e]));
const nearBounds=(r)=>pointInUrbanBounds({x:(r.a[0]+r.b[0])/2,z:(r.a[1]+r.b[1])/2},4);
const countRoad=new Map();
const sourceRoads=[];
const segmentKey=r=>[r.a,r.b].map(p=>p.map(x=>Number(x).toFixed(2)).join(',')).sort().join(':');
const already=new Set();
function addRoad(r){
 const key=norm(r.name);
 if(!key||r.tunnel||r.bridge||r.access==='private'||!nearBounds(r))return;
 const short=segmentKey(r),id=key+'|'+short;
 if(already.has(id))return;already.add(id);
 if(!countRoad.has(key))countRoad.set(key,{key,name:P.get(key)??r.name,rows:[],classes:new Set(),drawn:new Set(),priority:P.has(key)});
 const group=countRoad.get(key);group.classes.add(r.highway||r.tags?.highway||'game fallback');
 const row={...r,streetKey:key};group.rows.push(row);sourceRoads.push(row);
}
for(const r of N.roads)if(major.has(r.highway)||P.has(norm(r.name)))addRoad(r);
const seenInSource=new Set(countRoad.keys());
for(const r of WORLD.roads){
 const k=norm(r.name);
 if(!seenInSource.has(k)&&P.has(k))addRoad(r);
 if(countRoad.has(k)&&!r.bridge&&!r.tunnel&&nearBounds(r))countRoad.get(k).drawn.add(segmentKey(r));
}
const near=spatialIndex(sourceRoads,r=>bounds([r.a,r.b]),72);
for(const g of countRoad.values()){
 const [xa,z0,xb,z1]=bounds(g.rows.flatMap(r=>[r.a,r.b]));g.eastWest=xb-xa>=z1-z0;
 // Main axis defines orientation; each local segment is aligned to that sign,
 // even if OSM way direction differs, so two opposite carriageways agree.
}
const eligible=(e)=>{
 const t=e.tags||{};
 return t.name&&t.name.trim()&&(t.shop&&t.shop!=='vacant'||['cafe','restaurant','bar','pub','fast_food','bank','bureau_de_change','pharmacy','post_office','ice_cream','marketplace','car_wash','car_rental','clinic','doctors','dentist','veterinary','cinema','theatre','money_transfer','driving_school'].includes(t.amenity)||
 ['hotel','hostel','guest_house'].includes(t.tourism)||['fitness_centre','sports_centre'].includes(t.leisure))&&
 t.disused!=='yes'&&t.abandoned!=='yes'&&t.indoor!=='yes'&&t.location!=='underground'&&t.access!=='private'&&(!t.level||['0','ground','G'].includes(t.level));
};
const ownerBase=new Map();
const central=boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]);
const representedByFullLayer=[...central,...reviewedPetroFrontage(WORLD,central)];
function reserve(rows,kind){
 for(const s of rows){
  const id=sourceId(s);if(!id)continue;
  const old=ownerBase.get(id);if(old?.type==='physical'&&kind!=='physical')continue;
  ownerBase.set(id,{type:kind,site:s});
 }
}
reserve(E.storefronts,'label');
reserve(BUSINESS_SIGNS,'label'); // registry alone is not proof of an entrance or opening
for(const s of N.storefronts){
 const grocer=['greengrocer','supermarket','convenience','marketplace'].includes(s.shop||s.kind);
 reserve([s],grocer?(MARKET_FRONTAGE_WIDTHS.has(s.id)?'physical':'label'):KIT_IDS.includes(s.model)?'physical':'label');
}
reserve(representedByFullLayer,'physical');
const draftById=new Map(draft.sites.map(s=>[sourceId(s),s]));
const worldBySource=new Map(WORLD.buildings.map(b=>[sourceId(b),b]).filter(([id])=>id));
const part=(e)=>{
 if(e.type==='node'&&Number.isFinite(e.lat)&&Number.isFinite(e.lon))return project(e);
 if(e.type==='way'&&e.nodes?.length>=4&&e.nodes[0]===e.nodes.at(-1)&&e.nodes.every(id=>nodes.has(id))){
  const p=e.nodes.slice(0,-1).map(i=>project(nodes.get(i)));return p.reduce((a,v)=>[a[0]+v[0]/p.length,a[1]+v[1]/p.length],[0,0]);
 }
 const g=worldBySource.get(e.type+'/'+e.id);return g?.p?.reduce((a,v)=>[a[0]+v[0]/g.p.length,a[1]+v[1]/g.p.length],[0,0])??null;
};
function resultSlot(x,z,namedStreetOrNull){
 const exact=norm(namedStreetOrNull);const canJoin=exact&&countRoad.has(exact);
 const options=[];
 for(const r of near(x,z,38)){
  const q=nearestPoint([x,z],r.a,r.b),d=Math.hypot(x-q[0],z-q[1]);
  if(d>.5*(r.w||0)+22)continue;
  const [dx,dz]=[r.b[0]-r.a[0],r.b[1]-r.a[1]],group=countRoad.get(r.streetKey);
  const s=group.eastWest?Math.sign(dx||-dz):Math.sign(-dz||dx),cross=(dx*(z-q[1])-dz*(x-q[0]))*s;
  if(Math.abs(cross)<.18*Math.hypot(dx,dz))continue;
  options.push({key:r.streetKey,side:cross<0?'left':'right',d,priority:canJoin&&exact===r.streetKey?-30:0});
 }
 options.sort((a,b)=>a.d+a.priority-b.d-b.priority||a.key.localeCompare(b.key,'en'));
 const a=options[0],competing=options.find(o=>a&&o.key!==a.key&&o.priority===a.priority);
 if(!a||!a.priority&&competing&&Math.abs(a.d-competing.d)<1.25)return null;
 return a;
}
const newLedger=()=>({sourceNamed:0,basePhysical:0,baseLabelOnly:0,baseRegistryOnly:0,draftNamed:0,draftPlain:0,unresolved:0,streetViewObserved:0});
const ledger=new Map([...countRoad.values()].map(g=>[g.key,{name:g.name,priority:g.priority,classes:[...g.classes].sort(),
 sourceSegments:g.rows.length,playableSegments:g.drawn.size,axis:g.eastWest?'eastbound':'northbound',left:newLedger(),right:newLedger()}]));
const tracked=new Set(),assigned=new Set(),orphan={sourceNamed:0,runtimeExisting:0,draft:0};
for(const e of archive.elements){
 if(!eligible(e))continue;
 const id=e.type+'/'+e.id,p=part(e);if(!p||!pointInUrbanBounds({x:p[0],z:p[1]},4))continue;
 const owner=ownerBase.get(id),next=draftById.get(id);
 const knownStreet=owner?.site?.street||next?.street||e.tags['addr:street'];
 const m=resultSlot(...p,knownStreet);
 if(!m){orphan.sourceNamed++;continue;}
 const row=ledger.get(m.key)[m.side];row.sourceNamed++;tracked.add(id);
 if(owner){row[owner.type==='physical'?'basePhysical':'baseLabelOnly']++;assigned.add(id);}
 if(next){row.draftNamed++;assigned.add(id);}
 if(!next&&owner?.type!=='physical')row.unresolved++;
}
for(const [id,owner] of ownerBase){
 if(tracked.has(id))continue;
 const s=owner.site;
 if(!s.name||!Number.isFinite(s.x)||!Number.isFinite(s.z))continue;
 const a=resultSlot(s.x,s.z,s.street);
 if(!a){orphan.runtimeExisting++;continue;}
 ledger.get(a.key)[a.side].baseRegistryOnly++;
}
for(const [id,s] of draftById){
 if(assigned.has(id))continue;
 const a=resultSlot(s.x,s.z,s.street);
 if(!a){orphan.draft++;continue;}
 ledger.get(a.key)[a.side][s.name?'draftNamed':'draftPlain']++;
}
const roads=[...ledger.values()].sort((a,b)=>norm(a.name).localeCompare(norm(b.name),'en'));
const totals=roads.flatMap(r=>[r.left,r.right]).reduce((n,row)=>{for(const [k,v] of Object.entries(row))n[k]=(n[k]||0)+v;return n;},{});
const result={baseCommit:BASE,comparisonPr:26296,comparisonDraftCommit:DRAFT,coverageSource:'Retained OSM September 12 2026',archiveSha256:archived.sha256,
scope:{namedStreetCount:roads.length,streetSides:roads.length*2,sourceSegments:roads.reduce((n,r)=>n+r.sourceSegments,0),
 unresolvedPriorityNames:[...P].filter(([key])=>!countRoad.has(key)).map(([,name])=>name)},
 totals,unassigned:orphan,roads};
const columns=['sourceNamed','basePhysical','baseLabelOnly','baseRegistryOnly','draftNamed','draftPlain','unresolved','streetViewObserved'];
const tsv=['street\tside\taxis\tpriority\thighway\tsourceSegmentsAcrossStreet\tplayableSegmentsAcrossStreet\t'+columns.join('\t')+'\tvisualEvidence',
 ...roads.flatMap(r=>['left','right'].map(side=>[r.name,side,r.axis,r.priority,r.classes.join(','),r.sourceSegments,r.playableSegments,...columns.map(c=>r[side][c]),'needs dated side imagery'].join('\t')))].join('\n')+'\n';
await Promise.all([
 writeFile(join(root,'tirana-major-road-frontages-ledger.json'),JSON.stringify({...result,roads:undefined},null,2)+'\n'),
 writeFile(join(root,'tirana-major-road-frontages-ledger.tsv'),tsv)
]);
console.log(JSON.stringify({...result,roads:undefined},null,2));
