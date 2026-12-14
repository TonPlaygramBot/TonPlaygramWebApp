// Offline compilation. Read extract_transit.py output. Keep the original
// road-side half plane, even when a stop pin needs a short kerb correction.
import {readFileSync,writeFileSync} from 'node:fs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {pointInUrbanBounds} from '../../src/games/tiranastreets/shared/urbanBounds.mjs';
import {bounds,spatialIndex,nearestPoint,distance,inside} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {CITY_COMPLETION} from '../../src/games/tirana-city-completion/data.mjs';
import {CANOPY_TREES} from '../../src/games/tirana-street-life/canopyRegistry.mjs';
import {STREET_LIFE} from '../../src/games/tirana-street-life/registry.mjs';
import {KAVAJA_RACK_POINTS,rackIntersectsSegment} from '../../src/games/tirana-environment/kavajaRacks.mjs';
import {RIVER_SEGMENTS} from '../../src/games/tiranastreets/shared/landscape.mjs';

import {STREET_PROPS} from '../../src/games/tiranastreets/shared/streetDressing.mjs';
import {JUNCTION_NAMES} from '../../src/games/tirana-street-detail/junctionNameData.mjs';
import {STREET_NAMES} from '../../src/games/tirana-street-detail/streetNameData.mjs';
import {URBAN_SIGNS} from '../../src/games/tirana-street-detail/urbanSignsData.mjs';
import {GUIDE_SIGNS} from '../../src/games/tirana-street-detail/guideSignsData.mjs';
import {pavementFrame} from '../../src/games/tirana-environment/pavementFinish.mjs';
import {roadBendCaps,generatedPavingRing} from '../../src/games/tirana-environment/roadSurfaceCore.mjs';
import {CLIPPED_WALL_PANELS} from '../../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';

const caps=roadBendCaps(WORLD.roads);
const segment=(x,z,u,v)=>({a:[x,z],b:[u,v]});
const walls=spatialIndex([
 ...[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,...RESIDENTIAL_FRONTAGE_PANELS]
  .map(row=>segment(...row.slice(2,6))),
 ...RESIDENTIAL_YARD_ROWS.map(row=>segment(...row))
],s=>bounds([s.a,s.b]));
function isRaised(x,z,r){
 const frame=pavementFrame(r);
 if(frame?.profile!==1)return false;
 const side=(r.b[0]-r.a[0])*(z-r.a[1])-(r.b[1]-r.a[1])*(x-r.a[0]);
 if(!(side>0?frame.right:frame.left))return false;
 const ring=generatedPavingRing(r,caps);
 return ring&&inside(x,z,ring);
}
function deckHeight(id,kind,x,z,yaw,nearby){
 if(nearby.some(r=>isRaised(x,z,r)))return .23;
 if(kind==='shelter'){
  // Komuna Parisit faces a shop apron extending past the road ring.
  // The west end clips the rendered brickwork on the low verge setting.
  if(id===2619377176&&x===-871.779&&z===974.69&&yaw===2.577)return .23;
  // A path can cross one end of a platform without crossing its pin.
  // Sample both support posts, each seat and the shoes on the road side.
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for(const u of [-1.64,-.405,.405,1.64])for(const v of [-.66,-.35,.1,.53]){
   if(nearby.some(r=>isRaised(x+c*u+s*v,z-s*u+c*v,r)))return .23;
  }
 }
 return .08;
}
const rows=readFileSync(process.argv[2],'utf8').trim().split('\n').map(s=>JSON.parse(s));
const routes=new Map(),colours={},relations={};
for(const [rid,t,members] of rows)if(t.route==='bus'&&t.ref){
 for(const id of members){
  if(!routes.has(id))routes.set(id,new Set());
  routes.get(id).add(t.ref);
 }
 if(/^#[0-9a-f]{6}$/i.test(t.colour))colours[t.ref]=t.colour;
 (relations[t.ref]??=[]).push(rid);
}
// 9-Katëshi uses its own parked bicycle display.
const original=new Set([6847572247,...STREET_LIFE.stops.map(s=>+s.id.split('/')[1]),...KAVAJA_RACK_POINTS.map(r=>+r[0])]);
const roads=spatialIndex(WORLD.roads,r=>bounds([r.a,r.b]));
const water=spatialIndex([...WORLD.water.filter(Array.isArray),...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))],bounds);
const river=spatialIndex(RIVER_SEGMENTS,r=>bounds([r.a,r.b]));
const houses=spatialIndex(WORLD.buildings,b=>bounds(b.p));
const signs=[...JUNCTION_NAMES,...STREET_NAMES,...URBAN_SIGNS,...GUIDE_SIGNS].map(([,x,z])=>({x,z}));
const props=spatialIndex([...signs,...STREET_PROPS,...CANOPY_TREES,...CITY_COMPLETION.trees,...CITY_COMPLETION.fixtures,
 ...STREET_LIFE.stops,...STREET_LIFE.advertising,...STREET_LIFE.storefronts],p=>[p.x,p.z,p.x,p.z]);
const placed=[];
const round=n=>Math.round(1000*n)/1000;
function fit(id,x,z,t,bike){
 const nearby=roads(x,z,38),point=[x,z];
 const best=nearby.filter(r=>!r.walk&&!r.cycle&&!r.bridge&&!r.tunnel&&r.w>=3)
  .map(r=>({r,d:distance(point,r.a,r.b)})).sort((a,b)=>a.d-b.d)[0];
 if(!best||best.d>(bike?35:21)||best.d<.05)return;
 const {r}=best,q=nearestPoint(point,r.a,r.b);
 const yaw=round(Math.atan2(q[0]-x,q[1]-z)),c=Math.cos(yaw),s=Math.sin(yaw);
 const buildings=houses(x,z,6),fixtures=props(x,z,12),streams=river(x,z,30),lakes=water(x,z,6);
 const offsets=bike?[0]:[0,.55,1.1,1.65,2.2,2.75,3.3];
 for(const kind of bike?['rack']:t.shelter==='yes'?['shelter','post']:['post']){
  const [halfWidth,halfDepth]=kind==='rack'?[1.02,.86]:kind==='shelter'?[1.79,.77]:[.64,.13];
  const radius=Math.hypot(halfWidth,halfDepth);
  for(const extra of offsets){
   const X=round(x-s*extra),Z=round(z-c*extra);
   if(!pointInUrbanBounds({x:X,z:Z},radius+1))continue;
   const site={x:X,z:Z,halfWidth,halfDepth,yaw};
   const cuts=(a,b,pad)=>rackIntersectsSegment(site,a,b,pad);
   if(nearby.some(r=>cuts(r.a,r.b,r.w/2+.12))||walls(X,Z,4).some(p=>cuts(p.a,p.b,.18)))continue;
   const blocks=(ring,holes=[])=>inside(X,Z,ring,holes)||ring.some((a,i)=>cuts(a,ring[(i+1)%ring.length],.14));
   if(buildings.some(b=>blocks(b.p,b.holes))||lakes.some(p=>blocks(p))||streams.some(v=>cuts(v.a,v.b,v.width/2+.4)))continue;
   if(fixtures.some(p=>Math.hypot(X-p.x,Z-p.z)<radius+(p.shelter||p.terrace?2.4:p.crown ? .55 : p.kind==='bicycle_rack' ? 1.1 : .42)))continue;
   if(placed.some(p=>Math.hypot(X-p.x,Z-p.z)<radius+p.radius+.35))continue;
   placed.push({id,x:X,z:Z,radius});
   return [id,X,Z,yaw,kind,t.name||'',bike?Number(t.capacity):[...(routes.get(id)||[])].sort().join(' '),
    t.bench==='yes'?1:0,x,z,deckHeight(id,kind,X,Z,yaw,nearby)];
  }
 }
}
const accepted=[];
const nodes=rows.filter(r=>r.length===4&&!original.has(r[0])).sort((a,b)=>a[0]-b[0]);
for(const bike of [false,true])for(const [id,x,z,t] of nodes){
 if(bike?!(t.amenity==='bicycle_parking'&&t.bicycle_parking==='stands'&&Number(t.capacity)>=2&&
  !['private','no','customers'].includes(t.access)&&t.indoor!=='yes'&&t.covered!=='yes'):
  !(t.highway==='bus_stop'&&t.name&&t.bus!=='no'))continue;
 const p=fit(id,x,z,t,bike);
 if(p)accepted.push(p);
}
if(accepted.length<100)throw Error('Incomplete extract');
const encode=o=>JSON.stringify(o);
writeFileSync(new URL('../../src/games/tirana-street-life/transitSites.ts',import.meta.url),
 '// © OpenStreetMap contributors, ODbL-1.0. Generated by scripts/tirana/compileTransit.mjs\n'+
 'export const LINE_COLOURS: Record<string,string> = '+encode(colours)+';\n'+
 'export const LINE_RELATIONS: Record<string,number[]> = '+encode(relations)+';\n'+
 'export type SiteRow = [id:number,x:number,z:number,yaw:number,kind:"post"|"shelter"|"rack",name:string,linesOrCapacity:string|number,bench:number,mappedX:number,mappedZ:number,level:number];\n'+
 "export {TRANSIT_SITES} from './transitRows.mjs';\n");
writeFileSync(new URL('../../src/games/tirana-street-life/transitRows.mjs',import.meta.url),
 '// © OpenStreetMap contributors, ODbL-1.0. Generated by scripts/tirana/compileTransit.mjs\n'+
 'export const TRANSIT_SITES = [\n'+accepted.map(r=>encode(r)).join(',\n')+'\n];\n');
console.log('sites',Object.fromEntries(Object.entries(Object.groupBy(accepted,r=>r[4])).map(([k,a])=>[k,a.length])));
console.log(accepted.filter(r=>/Trenit|Materniteti|Shkencat|Dibra|Medreseja|Selvija|QSUT/.test(r[5])));
