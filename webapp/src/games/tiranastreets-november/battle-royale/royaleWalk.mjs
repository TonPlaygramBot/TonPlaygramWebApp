// Both the optional recovery beacons and the ring compass check a copy of
// the real avatar capsule. Never steer the player or move the camera here.
const raise=({x,y,z})=>({x,y:y+1,z});
export function walkSegment(world,q,dx,dz,cars){
 const x=q.x+dx,z=q.z+dz,from=raise(q);
 if(world.move(q,dx,dz,1.78,.28)||Math.hypot(x-q.x,z-q.z)>.08)return false;
 const floor=world.surface(q.x,q.z,q.y+.28);
 if(!Number.isFinite(floor)||Math.abs(q.y-floor)>.32||!world.clearance(q,1.78,.42))return false;
 q.y=floor;
 return world.clear(from,raise(q),cars);
}

const turns=[0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2];
const stride=.9;
// This is a suggestion for the next few steps, not a promise of a path
// through streets we haven't checked. Try the direct return first, then
// retain the same side of a detour until the direct walk opens up again.
export class RingCompass {
 side=1;
 bearing=null;
 step(sim,destination){
  const {player:p,body,world}=sim;
  this.bearing=null;
  if(!destination||!body?.grounded||!Number.isFinite(body.y)||p.carId||p.aircraftId||p.health<=0){
   this.side=1;
   return;
  }
  const dx=destination.x-p.x,dz=destination.z-p.z;
  if(Math.hypot(dx,dz)<stride)return;
  const angle=Math.atan2(dz,dx),cars=sim.cars();
  // A blocked direction costs one or two short sweeps. At most five
  // headings are tested per AI tick. No opponent positions are consulted.
  for(const turn of turns){
   const a=angle+turn*this.side,x=Math.cos(a)*stride,z=Math.sin(a)*stride;
   const q={x:p.x,y:body.y,z:p.z};
   if(!walkSegment(world,q,x,z,cars)||!walkSegment(world,q,x,z,cars))continue;
   if(turn<0)this.side*=-1;
   this.bearing={x:p.x,z:p.z,y:body.y,degrees:Math.atan2(x,-z)*180/Math.PI,detour:turn!==0};
   break;
  }
 }
 read(sim){
  const b=this.bearing,{player:p,body}=sim;
  if(!b||p.carId||p.aircraftId||!body?.grounded||p.health<=0||
    Math.abs(b.y-body.y)>.32||Math.hypot(b.x-p.x,b.z-p.z)>1.25)return null;
  return {degrees:b.degrees,detour:b.detour};
 }
}
