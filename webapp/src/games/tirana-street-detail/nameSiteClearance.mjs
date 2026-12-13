// Offline only. Build the clearance indices once for the entire city.
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {SIGNALS,SHOP,segmentDistance} from '../tiranastreets/shared/streetLayout.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {RIVER_SEGMENTS} from '../tiranastreets/shared/landscape.mjs';
import {CITY_COMPLETION} from '../tirana-city-completion/data.mjs';
import {bounds,inside,spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import {CANOPY_TREES} from '../tirana-street-life/canopyRegistry.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {CLIPPED_WALL_PANELS} from '../tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../tirana-environment/residentialYardData.mjs';
const segment=(ax,az,bx,bz)=>({a:[ax,az],b:[bx,bz],pad:1.5});
const lines=spatialIndex([
 ...WORLD.roads.filter(r=>r.walk||r.cycle).map(r=>({a:r.a,b:r.b,pad:r.w/2+.32})),
 ...RIVER_SEGMENTS.map(r=>({...r,pad:r.width/2+1.5})),
 ...[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,...RESIDENTIAL_FRONTAGE_PANELS]
  .map(r=>segment(...r.slice(2,6))),
 ...RESIDENTIAL_YARD_ROWS.map(r=>segment(...r))
],r=>bounds([r.a,r.b]));
const water=spatialIndex([...WORLD.water.filter(w=>Array.isArray(w)),
 ...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))],bounds);
const points=spatialIndex([
 ...CANOPY_TREES,...CITY_COMPLETION.fixtures,...CITY_COMPLETION.trees,
 ...STREET_LIFE.stops,...STREET_LIFE.advertising,...STREET_LIFE.storefronts
],p=>[p.x,p.z,p.x,p.z]);
export function clearNameSite(x,z,radius=1.25){
 const near=p=>Math.hypot(p.x-x,p.z-z);
 return pointInUrbanBounds({x,z},3)&&near(SHOP)>15&&clearStreetPoint({x,z},radius)&&
  !SIGNALS.some(p=>near(p)<p.width/2+4)&&!water(x,z).some(p=>inside(x,z,p))&&
  !points(x,z,6).some(p=>near(p)<(p.crown?3.4:p.shelter||p.terrace?5:2.5))&&
  !lines(x,z,24).some(r=>segmentDistance(x,z,r.a,r.b)<r.pad);
}
