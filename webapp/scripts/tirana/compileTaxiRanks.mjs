// Offline compiler. Search only the mapped side of the street, anchored to
// rank nodes or a point inside a tagged rank polygon. No on-road vehicles.
import {readFileSync,writeFileSync} from 'node:fs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {pointInUrbanBounds} from '../../src/games/tiranastreets/shared/urbanBounds.mjs';
import {bounds,spatialIndex,nearestPoint,distance,inside} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {CITY_COMPLETION} from '../../src/games/tirana-city-completion/data.mjs';
import {CANOPY_TREES} from '../../src/games/tirana-street-life/canopyRegistry.mjs';
import {STREET_LIFE} from '../../src/games/tirana-street-life/registry.mjs';
import {rackIntersectsSegment} from '../../src/games/tirana-environment/kavajaRacks.mjs';
import {RIVER_SEGMENTS} from '../../src/games/tiranastreets/shared/landscape.mjs';
import {STREET_PROPS} from '../../src/games/tiranastreets/shared/streetDressing.mjs';
import {JUNCTION_NAMES} from '../../src/games/tirana-street-detail/junctionNameData.mjs';
import {STREET_NAMES} from '../../src/games/tirana-street-detail/streetNameData.mjs';
import {URBAN_SIGNS} from '../../src/games/tirana-street-detail/urbanSignsData.mjs';
import {GUIDE_SIGNS} from '../../src/games/tirana-street-detail/guideSignsData.mjs';
import {CLIPPED_WALL_PANELS} from '../../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';
import {TRANSIT_SITES} from '../../src/games/tirana-street-life/transitSites.ts';
import {createRide} from '../../src/games/tiranastreets-november/revolucion/cityRide.mjs';
import {paths} from '../../src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {createState} from '../../src/games/tiranastreets-november/shared/engine.mjs';
import {urbanDistance} from '../../src/games/tirana-east/terrainCore.mjs';

const entries=readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line));
if(entries.length<60)throw Error('Incomplete taxi source');
const segment=(x,z,u,v)=>({a:[x,z],b:[u,v]});
const walls=spatialIndex([
 ...[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,...RESIDENTIAL_FRONTAGE_PANELS]
  .map(row=>segment(...row.slice(2,6))),
 ...RESIDENTIAL_YARD_ROWS.map(row=>segment(...row))
],s=>bounds([s.a,s.b]));
const roads=spatialIndex([...WORLD.roads,...paths.map(p=>({a:[p.a.x,p.a.z],b:[p.b.x,p.b.z],w:p.width,walk:true}))],r=>bounds([r.a,r.b]));
const water=spatialIndex([...WORLD.water.filter(Array.isArray),...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))],bounds);
const grass=spatialIndex(WORLD.parks.filter(Array.isArray),bounds);
const river=spatialIndex(RIVER_SEGMENTS,r=>bounds([r.a,r.b]));
const houses=spatialIndex(WORLD.buildings,b=>bounds(b.p));
const signs=[...JUNCTION_NAMES,...STREET_NAMES,...URBAN_SIGNS,...GUIDE_SIGNS].map(([,x,z])=>({x,z}));
const cars=[...createRide(0).parked,...createState([],undefined,'royale-local-3d').cars];
const props=spatialIndex([...signs,...STREET_PROPS,...CANOPY_TREES,...CITY_COMPLETION.trees,...CITY_COMPLETION.fixtures,
 ...STREET_LIFE.stops,...STREET_LIFE.advertising,...STREET_LIFE.storefronts,
 ...TRANSIT_SITES.map(([,x,z,,kind])=>({x,z,pad:kind==='post' ? .7 : 2})),
 ...cars.map(p=>({...p,pad:3.4})),...CITY_COMPLETION.parking.flatMap(area=>area.bays.map(p=>({...p,pad:Math.hypot(p.w,p.d)/2})))
],p=>[p.x,p.z,p.x,p.z]);
const placed=[];
const round=x=>Math.round(x*1000)/1000;
function clear(x,z,yaw,car){
 const site={x,z,yaw,halfWidth:car?2.68:.435,halfDepth:car?1.16:.1};
 const radius=car?2.94:.46;
 if(!pointInUrbanBounds({x,z},radius+1)||urbanDistance(x,z)>0)return false;
 const cuts=(a,b,pad)=>rackIntersectsSegment(site,a,b,pad);
 const blocks=(ring,holes=[])=>inside(x,z,ring,holes)||ring.some((a,i)=>cuts(a,ring[(i+1)%ring.length],.18));
 if(roads(x,z,35).some(r=>cuts(r.a,r.b,r.w/2+(car&&!r.walk&&!r.cycle?2.03:.18))))return false;
 if(walls(x,z,6).some(w=>cuts(w.a,w.b,.34)))return false;
 if(car&&grass(x,z,6).some(p=>blocks(p)))return false;
 if(houses(x,z,6).some(b=>blocks(b.p,b.holes))||water(x,z,6).some(p=>blocks(p))||
    river(x,z,30).some(v=>cuts(v.a,v.b,v.width/2+.55)))return false;
 const near=(p,pad)=>cuts([p.x,p.z],[p.x,p.z],pad);
 const padding=p=>p.pad??(p.shelter||p.terrace ? 2.4 : p.crown ? .59 : p.name==='bicycle_rack' ? 1.1 : .52);
 if(props(x,z,11).some(p=>near(p,padding(p))))return false;
 return !placed.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+radius+1);
}
function plan(id,ring,tags){
 const area=ring.length>1;
 const [x,z]=area?ring.slice(1).reduce(([a,b],p)=>[a+p[0]/(ring.length-1),b+p[1]/(ring.length-1)],[0,0]):ring[0];
 if(area&&!inside(x,z,ring))return;
 const best=roads(x,z,26).filter(r=>!r.walk&&!r.cycle&&!r.bridge&&!r.tunnel&&r.w>=3)
  .map(r=>({r,d:distance([x,z],r.a,r.b)})).sort((a,b)=>a.d-b.d)[0];
 if(!best||best.d>18||best.d<.08)return;
 const {r,d}=best,q=nearestPoint([x,z],r.a,r.b);
 const yaw=Math.round(Math.atan2(q[0]-x,q[1]-z)*1e5)/1e5,c=Math.cos(yaw),s=Math.sin(yaw);
 const at=(u,v)=>[round(x+u*c-v*s),round(z-u*s-v*c)];
 const valid=(u,v,car=false)=>{const p=at(u,v);return clear(...p,yaw,car)?p:null};
 let post;
 for(const outward of [0,.55,1.1,1.65,2.2,2.75,3.3,3.85]){
  for(const along of [0,.64,-.64,1.28,-1.28]){
   post=valid(along,outward);
   if(post)break;
  }
  if(post)break;
 }
 if(!post)return;
 let bay;
 for(const along of [0,1,-1,2,-2,3.3,-3.3,3.95,-3.95]){
  for(const away of [0,.5,1,1.5,2,2.5,3,3.5]){
   if(d+away-r.w/2>6.1||Math.hypot(along,away)>4.1)continue;
   const p=valid(along,away,true);
   if(!p||Math.abs(c*(p[0]-post[0])-s*(p[1]-post[1]))<3.25)continue;
   if(area&&![[-2.68,-1.16],[2.68,-1.16],[2.68,1.16],[-2.68,1.16]].every(([a,b])=>inside(...at(along+a,away+b),ring)))continue;
   bay=p;break;
  }
  if(bay)break;
 }
 placed.push({x:post[0],z:post[1],radius:.46});
 if(bay)placed.push({x:bay[0],z:bay[1],radius:2.94});
 return {id,point:[round(x),round(z)],x:post[0],z:post[1],yaw,street:r.name||tags['addr:street']||'',...(bay?{bay}:{})};
}
const ranks=entries.map(row=>plan(...row)).filter(Boolean);
console.log('taxi sources',entries.length,'ranks',ranks.length,'parked',ranks.filter(x=>x.bay).length,'reserved',cars.length);
console.log('omitted',entries.map(([id])=>id).filter(id=>!ranks.some(rank=>rank.id===id)));
writeFileSync(new URL('../../src/games/tirana-street-life/taxiRankData.mjs',import.meta.url),
 '// © OpenStreetMap contributors, ODbL-1.0. Generated by compileTaxiRanks.mjs.\n'+
 'export const TAXI_RANKS = [\n'+ranks.map(row=>JSON.stringify(row)).join(',\n')+'\n];\n');
