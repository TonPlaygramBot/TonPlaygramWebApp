import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {MAPPED_TREES} from '../tirana-city-source/registry.mjs';
import {CITY_COMPLETION} from '../tirana-city-completion/data.mjs';
import {STREET_LIFE} from '../tirana-street-life/streetLifeData.mjs';
import {distance} from '../tirana-city-completion/placementCore.mjs';

export const WATER_POINT_PAD=.65;
function compilePublicWaterPoints(){
 const placed=[];
 for(const row of NEIGHBOURHOOD.places){
  const t=row.tags;
  if(t?.amenity!=='drinking_water'||t.drinking_water==='no'||t.indoor==='yes'||t.location==='underground'||
   t.access==='private'||t.access==='no'||t.operator||!row.point?.every(Number.isFinite))continue;
  const [x,z]=row.point,p={x,z},near=(o,r)=>Math.hypot(o.x-x,o.z-z)<r;
  if(!pointInUrbanBounds(p,WATER_POINT_PAD)||!clearStreetPoint(p,WATER_POINT_PAD)||
   WORLD.roads.some(r=>r.walk&&distance(row.point,r.a,r.b)<r.w/2+WATER_POINT_PAD)||
   MAPPED_TREES.some(t=>near(t,1.1))||CITY_COMPLETION.fixtures.some(q=>near(q,1.3))||
   STREET_LIFE.stops.some(q=>near(q,3.0))||placed.some(q=>near(q,1.2)))continue;
  // Authored street-art model only: do not promise operating status or put a
  // potable-water label onto a snapshot record. Pins stay exactly in place.
  placed.push({id:row.id,source:row.source,x,z,refill:t.bottle==='yes'});
 }
 return placed;
}

let checked;
export function mappedPublicWaterPoints(blocked=()=>false){
 checked??=compilePublicWaterPoints();
 return checked.filter(p=>!blocked(p.x,p.z,WATER_POINT_PAD));
}
