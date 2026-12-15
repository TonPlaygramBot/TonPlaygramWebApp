import {roadVehicleFor} from '../shared/vehicleCollection.mjs';

// StreetWorld.move sweeps static solids. A runner has no separate gravity
// integration or vehicle controller, unlike the local character.
const radius=.34;
export function vehicleBlocksStep(world,from,to,cars){
 for(const car of cars){
  const dx=to.x-car.x,dz=to.z-car.z;
  if(Math.abs(dx)>10||Math.abs(dz)>10)continue;
  // The local fleet is bounded to 14 city/collection cars and 6 karts.
  // Use its actual dimensions without loading the full traffic simulation.
  const model=roadVehicleFor(car);
  const a=(car.w||model?.width||1.9)*.5+radius,b=(car.d||model?.length||4.5)*.5+radius;
  if(dx*dx+dz*dz>a*a+b*b)continue;
  const c=Math.cos(car.heading??0),s=Math.sin(car.heading??0);
  const depth=Math.min(a-Math.abs(dx*c-dz*s),b-Math.abs(dx*s+dz*c));
  if(depth<=0)continue;
  const base=world.surface(car.x,car.z,-Infinity);
  if(to.y>=base+1.5||to.y+1.78<=base)continue;
  // If a vehicle moved over an entrant between decisions, let them walk
  // back out. Never push or teleport the entrant with a correction.
  if(from){
   const x=from.x-car.x,z=from.z-car.z;
   if(depth<Math.min(a-Math.abs(x*c-z*s),b-Math.abs(x*s+z*c)))continue;
  }
  return true;
 }
 return false;
}

export function entrantStep(world,actor,angle,stride,cars=[]){
 if(!Number.isFinite(stride)||stride<=0||!Number.isFinite(angle))return actor;
 const q={x:actor.x,y:actor.y,z:actor.z};
 // Sample support as well as clearance during a burst. Descending several
 // treads in one decision must not be treated as a jump from a ledge.
 // The narrowest Royale treads are .28 m deep.
 const count=Math.ceil(stride/.28);
 const dx=Math.cos(angle)*stride/count,dz=Math.sin(angle)*stride/count;
 const from=cars.length?{x:actor.x,z:actor.z}:null;
 for(let i=0;i<count;i++){
  const {x,y,z}=q;
  world.move(q,dx,dz,1.78,.28);
  const moved=Math.hypot(q.x-x,q.z-z);
  if(!Number.isFinite(q.y)||Math.abs(q.y-y)>.32||!Number.isFinite(moved)||moved>stride/count+.04)return actor;
  if(q.x===x&&q.z===z)break;
  const floor=world.surface(q.x,q.z,q.y+.28);
  if(!Number.isFinite(floor)||Math.abs(floor-y)>.32||Math.abs(q.y-floor)>.32)return actor;
  const adjusted=floor!==q.y;
  q.y=floor;
  if(adjusted&&!world.clearance(q,1.78,radius))return actor;
  if(from){
   if(vehicleBlocksStep(world,from,q,cars))return actor;
   from.x=q.x;from.z=q.z;
  }
 }
 return q;
}
