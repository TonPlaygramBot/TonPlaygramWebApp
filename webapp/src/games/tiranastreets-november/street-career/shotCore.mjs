import { rayBox, pointAlong } from './spatialCore.mjs';
import { groundHeight } from '../../tirana-east/terrainCore.mjs';
// Only a live Career session registers the tank shells it is drawing.
// Do not add collisions to walking, vehicles, camera movement or online play.
const rooftopCasts=new WeakMap();
export function bindRoofTankCast(world,cast){
  rooftopCasts.set(world,cast);
  return ()=>{if(rooftopCasts.get(world)===cast)rooftopCasts.delete(world);};
}
export function tankBetween(world,from,to){
  const cast=rooftopCasts.get(world);
  if(!cast)return;
  const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z,length=Math.hypot(x,y,z);
  if(length>.0001)return cast(from,{x:x/length,y:y/length,z:z/length},length-.00001);
}
/** Shared player/NPC cover and body hit test. Distances are metres. */
export function traceShot(world,from,direction,range,cars,actors){
  let hit=world.cast(from,direction,range,cars),target=null;
  hit=rooftopCasts.get(world)?.(from,direction,hit.distance)??hit;
  // The follow camera traces this ray every frame. Reject actors outside
  // the unobstructed segment before sampling terrain or building a box.
  // A micron of slack keeps exact corner and parallel hits in the narrow phase.
  const x=from.x+direction.x*hit.distance,z=from.z+direction.z*hit.distance;
  const minX=Math.min(from.x,x)-.300001,maxX=Math.max(from.x,x)+.300001;
  const minZ=Math.min(from.z,z)-.300001,maxZ=Math.max(from.z,z)+.300001;
  for(const actor of actors){
    if(actor.x<minX||actor.x>maxX||actor.z<minZ||actor.z>maxZ)continue;
    if(actor.health<=0||actor.kind==='dealer'||actor.motion==='drive')continue;
    const y=actor.y??groundHeight(actor.x,actor.z)+.08;
    const distance=rayBox(from,direction,{min:{x:actor.x-.3,y,z:actor.z-.3},max:{x:actor.x+.3,y:y+(actor.height||1.76),z:actor.z+.3}},hit.distance);
    if(distance!==null&&distance<hit.distance){target=actor;hit={distance,point:pointAlong(from,direction,distance),kind:'actor',objectId:actor.id};}
  }
  return {hit,target};
}
export function hitMultiplier(actor,point){
  const relative=point.y-(actor.y??groundHeight(actor.x,actor.z)+.08);
  return relative>1.45?1.65:relative<.65?.7:1;
}
