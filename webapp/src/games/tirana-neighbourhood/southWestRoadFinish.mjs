/** © OpenStreetMap contributors, ODbL 1.0, via existing WORLD archive.
 * These are render palette selections, not a pavement survey, asset geometry,
 * or a change to grip, traffic, collision, routes or roadway widths.
 * Apply only as a fallback after existing authored corridor rules. */
const highway = new Set(['residential','living_street','unclassified','service','tertiary','secondary','primary']);
const restricted = (v) => v!=null && !['yes','designated','permissive'].includes(v);
const flagged = (v) => v!=null && ![false,0,'0','no',''].includes(v);
const point=(p)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
export function southWestRoadFinish(road,sidewalk=false){
 if(sidewalk||!road||!point(road.a)||!point(road.b)||!road.neighbourhood||
    !highway.has(road.highway)||road.walk||road.cycle||(!Number.isFinite(road.w)||road.w<2.0)||
    typeof road.id!=='string'||typeof road.way!=='string'||!road.id.startsWith(road.way+':')) return 0;
 const tags=road.tags;
 if(!tags||['bridge','tunnel','layer','ford','covered'].some(k=>flagged(road[k])||flagged(tags[k]))||
    restricted(road.access)||restricted(tags.access)||restricted(road.motorVehicle)||restricted(tags.motor_vehicle))return 0;
 const x=(road.a[0]+road.b[0])/2,z=(road.a[1]+road.b[1])/2;
 if(x>=-1400||z<400)return 0;
 if(tags.surface==='concrete')return 12;  // Existing neutral concrete-tone shader branch
 if(tags.surface==='compacted')return 17; // Existing compacted mineral-tone shader branch
 return 0;
}
