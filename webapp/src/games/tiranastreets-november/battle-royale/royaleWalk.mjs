import {ReturnRoute,walkSegment} from './royaleReturnRoute.mjs';
export {walkSegment};

const turns=[0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2];
const stride=.9;
// Keep the short compass as an immediate fallback while a longer path
// is still being checked, or when the local search cannot find a way out.
export class RingCompass {
 side=1;
 plan=null;
 bearing=null;
 step(sim,destination,now){
  const {player:p,body,world}=sim;
  this.bearing=null;
  if(!destination||!body?.grounded||!Number.isFinite(body.y)||p.carId||p.aircraftId||p.health<=0){
   this.plan=null;
   this.side=1;
   return;
  }
  const dx=destination.x-p.x,dz=destination.z-p.z;
  if(Math.hypot(dx,dz)<stride)return;
  const angle=Math.atan2(dz,dx),cars=sim.cars();
  if(Number.isFinite(now)&&Number.isFinite(destination.radius)){
   const start={x:p.x,z:p.z,y:body.y};
   if(!this.plan?.current(start,destination,now))this.plan=new ReturnRoute(start,destination,now,this.side);
   const route=this.plan.advance(world,start,destination,cars);
   if(route){
    this.bearing={...start,...route};
    return;
   }
  }else this.plan=null;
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
  return {degrees:b.degrees,detour:b.detour,...(b.trail?{trail:b.trail}:{})};
 }
}
