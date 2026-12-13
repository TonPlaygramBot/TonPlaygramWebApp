import {OUTDOOR_ROWS} from './outdoorRows.mjs';
import {TABLE_SCALE,RADIUS} from './outdoorCafeCore.mjs';

// The same city supports multiple tracks. Static placement is baked, while
// course ribbons, central tables and counters depend on the current scene.
export function districtTerraces(blocked,terraces=[],counters=[]){
 const result=[];
 for(const [id,,,buildingId,x,z,yaw,frontX,frontZ,width] of OUTDOOR_ROWS){
  if(blocked?.(frontX,frontZ,width)||blocked?.(x,z,RADIUS))continue;
  if(terraces.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+RADIUS+.15)||
     counters.some(p=>Math.hypot(p.x-x,p.z-z)<1.4+RADIUS))continue;
  result.push({id,buildingId,x,z,yaw,scale:TABLE_SCALE,radius:RADIUS});
 }
 return result;
}
