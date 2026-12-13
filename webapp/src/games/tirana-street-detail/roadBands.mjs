import {ROAD_BANDS} from './roadBandData.mjs';
import {streetFrame,touchesCrossing} from './nodeZebras.mjs';

// These are scenery profiles only. They do not change the car suspension,
// driving surface, routes, obstacle state or centre of either carriageway.
export function roadBands(origin,near,occupied,zones,arrows=[],rows=ROAD_BANDS){
  const bands=[];
  if(origin?.[0]!==41.3275||origin[1]!==19.8188)return bands;
  for(const [node,x,z,kind] of rows){
    if(kind!=='bump'&&kind!=='rumble_strip')continue;
    const bump=kind==='bump',d=bump?.54:1.52;
    const frame=streetFrame(node,x,z,null,null,near,d);
    if(!frame)continue;
    const {arms,dx,dz,zone}=frame;
    if(!arms[0].name||arms[0].name!==arms[1].name||arms.some(r=>
      (r.nodeA!==node&&r.nodeB!==node)||r.tags?.surface!=='asphalt'||
      r.tags?.junction||['private','no'].includes(r.motorVehicle??r.tags?.motor_vehicle)))continue;
    const p={kind:bump?'road-bump':'rumble-strip',node,evidence:'osm-node:'+node,
      x,z,w:2*zone.length,d,yaw:Math.atan2(-dz,dx),reserved:zone};
    const pad=Math.hypot(p.w,p.d)/2;
    if(occupied(x,z,pad)||
      zones.some(c=>Math.abs(c.x-x)<c.length+pad+3&&Math.abs(c.z-z)<c.length+pad+3&&touchesCrossing(c,p,.45))||
      arrows.some(a=>Math.hypot(x-a.x,z-a.z)<pad+2.4)||
      bands.some(b=>touchesCrossing(b.reserved,p,.45)))continue;
    bands.push(p);
  }
  return bands;
}
