// Keep surveyed public parking at its exact node. Existing area-specific
// kits have first ownership. Missing hardware directions are game estimates.
import {PUBLIC_RACK_NODES} from './publicRackNodes.mjs';
import {KAVAJA_RACK_POINTS,rackIntersectsSegment,rackFootprint} from '../../src/games/tirana-environment/kavajaRacks.mjs';
import {bounds,inside,distance,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {pointInUrbanBounds} from '../../src/games/tiranastreets/shared/urbanBounds.mjs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {SHOP} from '../../src/games/tiranastreets/shared/streetLayout.mjs';
import {RAILINGS,RIVER_SEGMENTS} from '../../src/games/tiranastreets/shared/landscape.mjs';
import {TRANSIT_SITES} from '../../src/games/tirana-street-life/transitSites.ts';
import {STREET_LIFE} from '../../src/games/tirana-street-life/streetLifeData.mjs';
import {ARTERIAL_FRONTAGES} from '../../src/games/tirana-street-life/arterialFrontageData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {COURTYARD_ROWS,OUTDOOR_ROWS} from '../../src/games/tirana-street-life/outdoorRows.mjs';
import {roadBendCaps,generatedPavingRing,roadRing} from '../../src/games/tirana-environment/roadSurfaceCore.mjs';
import {pavementFrame} from '../../src/games/tirana-environment/pavementFinish.mjs';
import {CLIPPED_WALL_PANELS} from '../../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';
import {SQUARE_GARDEN_TREES} from '../../src/games/tirana-landmarks/squareGarden.mjs';
import {CITY_COMPLETION} from '../../src/games/tirana-city-completion/data.mjs';

const segment=(x,z,u,v)=>({a:[x,z],b:[u,v]});
const segmentBounds=s=>bounds([s.a,s.b]);
const atGrade=r=>!r.tunnel&&!r.bridge&&Number(r.layer??r.tags?.layer??0)===0;
const crosses=(site,ring,pad=0)=>inside(site.x,site.z,ring)||
 ring.some((a,i)=>rackIntersectsSegment(site,a,ring[(i+1)%ring.length],pad));

/** Same 1.2 m inner sidewalk corridor as terraceClearance, including the
 * asphalt clip margin. Test the real rotated box, not its enclosing circle. */
export function walkingClearance(roads) {
 const caps=roadBendCaps(roads),masks=new WeakMap();
 const nearby=spatialIndex(roads.filter(r=>atGrade(r)&&!r.walk&&!r.cycle&&r.w>0),segmentBounds,32);
 const blocked=site=>nearby(site.x,site.z,site.radius+24).some(r=>{
  if(!masks.has(r))masks.set(r,roadRing(r,r.w+.04+2*1.2,.1,caps));
  const mask=masks.get(r);
  return mask&&crosses(site,mask);
 });
 return {caps,nearby,blocked};
}

export function publicRacks(conflict,lights,props,walking){
 const {nearby,caps,blocked}=walking;
 const wallRows=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,
  ...RESIDENTIAL_AREA_BOUNDARY_PANELS,...RESIDENTIAL_FRONTAGE_PANELS];
 const walls=spatialIndex([...wallRows.map(r=>segment(...r.slice(2,6))),
  ...RESIDENTIAL_YARD_ROWS.map(r=>segment(...r)),...RAILINGS],segmentBounds);
 const water=spatialIndex([...WORLD.water.filter(Array.isArray),...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))],bounds);
 const river=spatialIndex(RIVER_SEGMENTS,segmentBounds);
 const homes=spatialIndex(WORLD.buildings,b=>bounds(b.p));
 const reserved=spatialIndex([
  ...lights.map(p=>({x:p.x,z:p.z,r:.3})),...props.map(p=>({x:p.x,z:p.z,r:p.radius})),
  ...[...STREET_LIFE.storefronts,...ARTERIAL_FRONTAGES,...ADDITIONAL_COMMERCIAL_FRONTAGES]
   .map(p=>({x:p.x,z:p.z,r:Math.hypot((p.width||4)/2,3)})),
  ...STREET_LIFE.advertising.map(p=>({x:p.x,z:p.z,r:2})),
  ...COURTYARD_ROWS.map(([,,x,z])=>({x,z,r:1.2})),...OUTDOOR_ROWS.map(([,,,,x,z])=>({x,z,r:1.2})),
  ...SQUARE_GARDEN_TREES.map(p=>({x:p.x,z:p.z,r:.55})),
  ...CITY_COMPLETION.parking.flatMap(p=>p.bays.map(q=>({x:q.x,z:q.z,r:Math.hypot(q.w,q.d)/2})))
 ],p=>[p.x-p.r,p.z-p.r,p.x+p.r,p.z+p.r],32);
 // 9-Katëshi has its own site and cycle display. Reserve the Kavaja
 // pilot and all transit IDs even when a race temporarily clips them.
 const owned=new Set([6847572247,...KAVAJA_RACK_POINTS.map(p=>+p[0]),...TRANSIT_SITES.map(p=>p[0])]);
 const rows=[],sites=[];
 for(const [id,x,z,kind,capacity] of PUBLIC_RACK_NODES){
  if(owned.has(id)||!pointInUrbanBounds({x,z},3)||Math.hypot(x-SHOP.x,z-SHOP.z)<16)continue;
  const local=nearby(x,z,35),point=[x,z];
  let best=35,street;
  for(const road of local){
   const d=distance(point,road.a,road.b);
   if(road.w>=3&&d<best){street=road;best=d;}
  }
  if(!street)continue;
  const yaw=+Math.atan2(street.a[1]-street.b[1],street.b[0]-street.a[0]).toFixed(6);
  const site=rackFootprint([id,x,z,kind,capacity,yaw]);
  const r=site.radius;
  // A truncated parking row could appear to fit a location where the
  // surveyed capacity actually would not. Require a complete model here.
  if(site.count<Math.ceil(capacity/(kind==='stands'?2:1)))continue;
  if(blocked(site)||conflict(site,r+.15)||sites.some(p=>Math.hypot(x-p.x,z-p.z)<r+p.radius+.4))continue;
  if(homes(x,z,r+.5).some(b=>crosses(site,b.p,.45)))continue;
  if(walls(x,z,r+.5).some(s=>rackIntersectsSegment(site,s.a,s.b,.25)))continue;
  if(river(x,z,35).some(s=>rackIntersectsSegment(site,s.a,s.b,s.width/2+.4))||
     water(x,z,r+.3).some(p=>crosses(site,p,.24)))continue;
  if(reserved(x,z,r+.25).some(p=>Math.hypot(x-p.x,z-p.z)<r+p.r+.25))continue;
  const raised=local.some(road=>{
   const frame=pavementFrame(road);
   if(frame?.profile!==1)return false;
   const side=(road.b[0]-road.a[0])*(z-road.a[1])-(road.b[1]-road.a[1])*(x-road.a[0]);
   if(!(side>0?frame.right:frame.left))return false;
   const ring=generatedPavingRing(road,caps);
   return ring&&inside(x,z,ring);
  });
  rows.push([id,x,z,kind,capacity,yaw,raised?.23:.08]);
  sites.push(site);
 }
 return rows;
}
