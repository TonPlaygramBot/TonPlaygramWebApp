import {COURTYARD_ROWS,OUTDOOR_ROWS} from './outdoorRows.mjs';
import {TABLE_SCALE,RADIUS} from './outdoorCafeCore.mjs';

// The same city supports multiple tracks. Static placement is baked, while
// course ribbons, central tables and counters depend on the current scene.
function occupied(x,z,terraces,counters){
 return terraces.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+RADIUS+.15)||
        counters.some(p=>Math.hypot(p.x-x,p.z-z)<1.4+RADIUS);
}

// Some venues have an explicit outdoor tag and a clear OSM point but no
// corresponding game storefront. Do not invent a host building or signage.
export function courtyardTerraces(blocked,terraces=[],counters=[]){
 const result=[];
 for(const [id,,x,z,yaw] of COURTYARD_ROWS){
  if(blocked?.(x,z,RADIUS)||occupied(x,z,terraces,counters))continue;
  result.push({id,buildingId:'',x,z,yaw,scale:TABLE_SCALE,radius:RADIUS});
 }
 return result;
}

export function districtTerraces(blocked,terraces=[],counters=[],matches){
 const result=[];
 for(const [id,,,buildingId,x,z,yaw,frontX,frontZ,width] of OUTDOOR_ROWS){
  if(matches&&!matches(id,buildingId,frontX,frontZ,yaw))continue;
  if(blocked?.(frontX,frontZ,width)||blocked?.(x,z,RADIUS))continue;
  if(occupied(x,z,terraces,counters))continue;
  result.push({id,buildingId,x,z,yaw,scale:TABLE_SCALE,radius:RADIUS});
 }
 return result;
}
