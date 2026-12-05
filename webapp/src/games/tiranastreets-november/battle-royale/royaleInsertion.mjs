// One short fictional flyover presentation. No flight controls or gameplay
// aircraft are spawned; the existing parachute takes over after release.
const OFFSETS=[[5,0],[-5,0],[0,5],[0,-5],[7,0],[-7,0],[0,7],[0,-7]];
const APPROACH=5.2,HOLD=1.8,HEIGHT=24;
const finite=(n)=>Number.isFinite(n);

export function createRoyaleInsertion(anchor,world){
 if(!anchor||![anchor.x,anchor.z].every(finite))return null;
 for(const [dx,dz] of OFFSETS){
  const x=anchor.x+dx,z=anchor.z+dz,y=world.surface(x,z,2)+.08;
  const target={x,y,z},launch={x,y:y+HEIGHT,z};
  if(!finite(y)||!world.clearance(target,1.8,.34)||!world.clearance(launch,1.8,.34)||
     !world.clear(launch,{x,y:y+.16,z}))continue;
  // Face a stable alternate direction at each site. The cosmetic flyover
  // always converges on the checked drop column, not a live flightpath.
  const side=Math.sin(anchor.x*.13+anchor.z*.07)>=0?1:-1;
  return {target,launch,fx:side*.81,fz:-.5864298765,elapsed:0,released:false};
 }
 return null;
}
export function sampleRoyaleInsertion(route){
 const progress=Math.max(0,Math.min(1,route.elapsed/APPROACH));
 const course=progress*progress*(3-2*progress),distance=(1-course)*92;
 const {launch,fx,fz}=route;
 const x=launch.x-fx*distance,z=launch.z-fz*distance,y=launch.y+3+(1-course)*20;
 return {x,y,z,fx,fz,heading:Math.atan2(-fx,-fz),progress,
   canJump:route.elapsed>=APPROACH,autoJump:route.elapsed>=APPROACH+HOLD};
}
export function advanceRoyaleInsertion(route,dt){
 if(!route.released&&finite(dt)&&dt>0)route.elapsed=Math.min(APPROACH+HOLD,route.elapsed+Math.min(dt,.15));
 return sampleRoyaleInsertion(route);
}
export function releaseRoyaleInsertion(route,sim){
 if(route.released||!sampleRoyaleInsertion(route).canJump||sim.player.carId||sim.player.aircraftId)return false;
 const p=sim.player,b=sim.body,access=sim.access;
 const before={x:p.x,z:p.z,speed:p.speed,y:b.y,grounded:b.grounded,vx:b.vx,vz:b.vz,vy:b.vy,parachute:access.parachute};
 Object.assign(p,{x:route.launch.x,z:route.launch.z,speed:0});
 Object.assign(b,{y:route.launch.y,grounded:false,vx:0,vz:0,vy:0});
 access.parachute={packed:true,open:false};
 if(!access.execute({id:'parachute'})){
  Object.assign(p,{x:before.x,z:before.z,speed:before.speed});
  Object.assign(b,{y:before.y,grounded:before.grounded,vx:before.vx,vz:before.vz,vy:before.vy});
  access.parachute=before.parachute;
  return false;
 }
 route.released=true;
 return true;
}
