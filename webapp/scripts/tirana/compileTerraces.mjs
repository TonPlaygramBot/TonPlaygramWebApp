// Offline join. No PBF, geometry searches or raw tenant records in the game.
import {readFileSync,writeFileSync} from 'node:fs';
import {STREET_LIFE} from '../../src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../../src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../../src/games/tirana-street-life/districtShops.mjs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {CITY_COMPLETION} from '../../src/games/tirana-city-completion/data.mjs';
import {MAPPED_TREES} from '../../src/games/tirana-city-source/registry.mjs';
import {CANOPY_TREES} from '../../src/games/tirana-street-life/canopyRegistry.mjs';
import {LAMPS} from '../../src/games/tirana-environment/urbanLampRegistry.mjs';
import {LANA_VERGE} from '../../src/games/tirana-environment/lanaBankData.mjs';
import {HYDROGRAPHY} from '../../src/games/tirana-environment/hydrography.mjs';
import {BANK_WIDTH} from '../../src/games/tirana-environment/riverShapeCore.mjs';
import {STREET_NAMES} from '../../src/games/tirana-street-detail/streetNameData.mjs';
import {GUIDE_SIGNS} from '../../src/games/tirana-street-detail/guideSignsData.mjs';
import {URBAN_SIGNS} from '../../src/games/tirana-street-detail/urbanSignsData.mjs';
import {JUNCTION_NAMES} from '../../src/games/tirana-street-detail/junctionNameData.mjs';
import {TRANSIT_SITES} from '../../src/games/tirana-street-life/transitSites.ts';
import {TAXI_RANKS} from '../../src/games/tirana-street-life/taxiRankData.mjs';
import {clearStreetPoint} from '../../src/games/tiranastreets/shared/streetSafety.mjs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {pointInUrbanBounds} from '../../src/games/tiranastreets/shared/urbanBounds.mjs';
import {cafeTerraceSites} from '../../src/games/tirana-street-life/outdoorCafeCore.mjs';
import {BENCHES} from '../../src/games/tirana-neighbourhood/benchSites.mjs';
import {groundHeight} from '../../src/games/tirana-east/terrainCore.mjs';
import {distance,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';

import {terraceClearance} from '../../src/games/tirana-street-life/terraceClearance.mjs';
import {reviewedRetailSites} from '../../src/games/tirana-street-life/reviewedRetailSites.mjs';
import {nineShops} from '../../src/games/tirana-street-life/nineShops.ts';

const {items,timestamp,sha256}=JSON.parse(readFileSync(process.argv[2],'utf8'));
const source=new Map(items.map(item=>[item.id,item]));
// The gallery has its own runtime decisions. Reserve its frontages and
// entrances, never assign an independent table inside a newly restored shop.
const gallery=nineShops();
const central=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...gallery];
const arterial=[...ARTERIAL_FRONTAGES,...LOCAL_SHOPS];
const registry=[...central,...arterial,...NEIGHBOURHOOD.storefronts];
const fronts=reviewedRetailSites(registry);
const clearance=terraceClearance(reviewedRetailSites(central),reviewedRetailSites(arterial),
 reviewedRetailSites(NEIGHBOURHOOD.storefronts));
const matches=new Map();
for(const f of fronts){
 const record=source.get(f.source?.split('org/').at(-1)??f.id);
 // An outdoor_seating=patio tag does not substantiate pavement seating.
 if(!record||record.outdoor==='patio'||record.kind!==f.kind||record.name!==f.name||!pointInUrbanBounds(f,4))continue;
 if(gallery.some(g=>g.id===f.id)||f.terrace||f.visualStyle||f.facadeEntrance||f.placementMatch==='estimated-adjacent-footprint')continue;
 matches.set(f.id,{...f,terrace:true,record});
}
// Exclude existing furniture and intercepted entrance lines, including other
// shop doors. Reuse the walking-path and road tests from the central terraces.
const obstacles=[];
function reserve(sites,r){
 for(const {x,z} of sites)obstacles.push({x,z,r});
}
reserve([...MAPPED_TREES,...CANOPY_TREES,...CITY_COMPLETION.trees,...LAMPS],.55);
reserve([...STREET_LIFE.stops,...STREET_LIFE.advertising,...CITY_COMPLETION.fixtures],1.45);
reserve([...JUNCTION_NAMES,...STREET_NAMES,...GUIDE_SIGNS,...URBAN_SIGNS,...LANA_VERGE].map(([,x,z])=>({x,z})),.9);
for(const [,x,z,,type] of TRANSIT_SITES)obstacles.push({x,z,r:type==='post'?.6:2.3});
reserve(TAXI_RANKS,.6);
for(const {bay} of TAXI_RANKS)if(bay)obstacles.push({x:bay[0],z:bay[1],r:2.6});
for(const f of fronts){
 if(f.terrace||f.visualStyle||f.facadeEntrance)reserve([f],4);
 for(const d of [.5,1.25,2,2.75])obstacles.push({x:f.x+Math.sin(f.yaw)*d,z:f.z+Math.cos(f.yaw)*d,r:.65});
}
if(!obstacles.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)))throw new Error('Invalid street fixture');
const nearby=spatialIndex(obstacles,p=>[p.x-p.r,p.z-p.r,p.x+p.r,p.z+p.r],32);
const occupied=(x,z,r)=>clearance.blocked(x,z,r)||nearby(x,z,r).some(o=>Math.hypot(o.x-x,o.z-z)<o.r+r);
const banks=HYDROGRAPHY.paths.filter(p=>p.lana).flatMap(p=>p.line.slice(1).map((b,i)=>({
 a:p.line[i],b,margin:p.width/2+BANK_WIDTH
})));
const clear=(p,pad)=>pointInUrbanBounds(p,pad)&&clearStreetPoint(p,pad)&&
 !banks.some(({a,b,margin})=>distance([p.x,p.z],a,b)<margin+pad);
const first=cafeTerraceSites([...matches.values()],{clear,avoid:occupied,walks:WORLD.roads});
// Every eligible host has priority over an extra table at an earlier café.
const second=cafeTerraceSites(first.map(p=>matches.get(p.id)),{clear,walks:WORLD.roads,
 avoid:(x,z,r)=>occupied(x,z,r)||first.some(p=>Math.hypot(x-p.x,z-p.z)<2.25)});
if(!first.length)throw new Error('No eligible businesses in extract');
const rows=[...first,...second].map(({id,x,z})=>{
 const f=matches.get(id);
 return [id,f.record.id,f.record.v,f.buildingId,x,z,f.yaw,f.x,f.z,Math.max(4,f.width)];
});
// Retain the original inner row, then inspect the rest of each frontage.
// First fill a missing side before extending another venue into a second row.
const existing=[...first,...second];
const benches=BENCHES.map(([,x,z,,w])=>({x,z,r:Math.hypot(w/200,.42)}));
const shade=spatialIndex(benches,t=>[t.x-t.r,t.z-t.r,t.x+t.r,t.z+t.r]);
const paths=spatialIndex(WORLD.roads.filter(r=>r.walk&&!r.bridge&&!r.tunnel),r=>{
 const {a,b,w=2.4}=r;
 return [Math.min(a[0],b[0])-w/2,Math.min(a[1],b[1])-w/2,Math.max(a[0],b[0])+w/2,Math.max(a[1],b[1])+w/2];
});
function vacant(p){
 const {x,z}=p,r=1.05;
 if(!clear(p,r)||occupied(x,z,r)||shade(x,z,r).some(b=>Math.hypot(x-b.x,z-b.z)<b.r+r)||
    existing.some(b=>Math.hypot(x-b.x,z-b.z)<2.25)||
    paths(x,z,r).some(b=>distance([x,z],b.a,b.b)<r+(b.w??2.4)/2))return false;
 const h=groundHeight(x,z);
 return [[.9,0],[-.9,0],[0,.9],[0,-.9]].every(([dx,dz])=>Math.abs(groundHeight(x+dx,z+dz)-h)<.08);
}
const placed=new Map();
for(const p of existing)placed.set(p.id,1+(placed.get(p.id)??0));
const extensions=[];
for(let n=1;n<=4;n++)for(const f of matches.values()){
 if((placed.get(f.id)??0)>=n)continue;
 const sin=Math.sin(f.yaw),cos=Math.cos(f.yaw);
 const at=(u,d)=>({x:f.x+cos*u+sin*d,z:f.z-sin*u+cos*d});
 // Do not leap across a road, through-path or building to a free area.
 if(![.9,1.45,2.05,2.65].every(d=>clear(at(0,d),.6)))continue;
 search:for(const d of [1.35,1.95,2.9,3.72,4.76,5.12]){
  for(const lateral of [1.76,2.12,2.47]){
   if(lateral>f.width/2+.27)continue;
   for(const sign of [-1,1]){
    const u=sign*lateral,p=at(u,d);
    if(!vacant(p))continue;
    let access=true;
    for(let delta=.5;delta<d;delta+=.4){
     const q=at(u,delta);
     if(!clear(q,.26)||paths(q.x,q.z,.26).some(b=>distance([q.x,q.z],b.a,b.b)<.26+(b.w??2.4)/2)){
      access=false;break;
     }
    }
    if(!access)continue;
    existing.push(p);placed.set(f.id,1+(placed.get(f.id)??0));
    extensions.push([f.id,f.record.id,f.record.v,f.buildingId,p.x,p.z,f.yaw,f.x,f.z,Math.max(4,f.width)]);
    break search;
   }
  }
 }
}
const registered=new Set(registry.map(f=>f.source?.split('org/').at(-1)??f.id));
const standalone=[];
for(const record of items){
 if(!record.point||registered.has(record.id)||record.outdoor==='patio')continue;
 const [x,z]=record.point;
 if(!pointInUrbanBounds({x,z},4)||!vacant({x,z}))continue;
 // No nameplate or invented building. A single table at the source point.
 const nearest=fronts.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b);
 if(Math.hypot(nearest.x-x,nearest.z-z)<5)continue;
 existing.push({x,z});standalone.push([record.id,record.v,x,z,nearest.yaw,record.kind,record.name]);
}
rows.push(...extensions);
const header='// © OpenStreetMap contributors, ODbL 1.0. Geofabrik Albania '+timestamp+'\n// '+sha256+
 '\n// Generated by scripts/tirana/compileTerraces.mjs. Furniture positions inferred.\n';
writeFileSync(process.argv[3]??new URL('../../src/games/tirana-street-life/outdoorRows.mjs',import.meta.url),header+
 'export const OUTDOOR_ROWS=[\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n];\n'+
 'export const COURTYARD_ROWS=[\n'+standalone.map(r=>JSON.stringify(r)).join(',\n')+'\n];\n');
console.log(placed.size,'frontages,',rows.length,'tables and',standalone.length,'independent tables');
