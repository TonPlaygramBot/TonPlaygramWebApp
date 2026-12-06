// A visual-only transport on a bounded, authored orbit around central Tirana.
// It never joins the vehicle fleet; the player is released into the same 3D world.
export const ROYALE_ORBIT=Object.freeze({x:-17,z:-78,rx:285,rz:238,seconds:52});
const START=-.72,OPEN=1.25,HEIGHT=123,DELTA_LIMIT=.15,MARGIN=22;
const finite=Number.isFinite;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const course=(t)=>{
 const a=START+t*2*Math.PI;
 return {x:ROYALE_ORBIT.x+ROYALE_ORBIT.rx*Math.cos(a),
   z:ROYALE_ORBIT.z+ROYALE_ORBIT.rz*Math.sin(a),dx:-ROYALE_ORBIT.rx*Math.sin(a),dz:ROYALE_ORBIT.rz*Math.cos(a)};
};
export function royaleDropPoint(u,v){
 if(!finite(u)||!finite(v))return null;
 const x=(u-.5)*2,z=(v-.5)*2;
 if(Math.hypot(x,z)>.93)return null;
 return {x:ROYALE_ORBIT.x+x*ROYALE_ORBIT.rx,z:ROYALE_ORBIT.z+z*ROYALE_ORBIT.rz};
}
export function selectRoyaleDropTarget(route,u,v){
 if(route.released)return false;
 const target=royaleDropPoint(u,v);
 if(!target)return false;
 const y=route.world.surface(target.x,target.z);
 if(!finite(y)||!route.world.clearance({...target,y:y+.05},1.8,.34))return false;
 // Only accept a pin with an actual reachable door window still ahead.
 let best=Infinity,releaseAt=null;
 for(let t=Math.max(OPEN,route.elapsed);t<=ROYALE_ORBIT.seconds;t+=.2){
  const at={...course(t/ROYALE_ORBIT.seconds),y:route.y-3};
  const dist=Math.hypot(at.x-target.x,at.z-target.z);
  if(dist<best&&launchAt(route.world,at)&&canGlideTo(at,{...target,y})&&hasGlideCorridor(route.world,at,{...target,y})){best=dist;releaseAt=t;}
 }
 if(releaseAt===null)return false;
 route.target={...target,y};route.releaseAt=releaseAt;
 return true;
}
function canGlideTo(at,target){
 return Math.hypot(at.x-target.x,at.z-target.z)<=Math.max(0,(at.y-target.y-6)*1.72);
}
function hasGlideCorridor(world,at,target){
 const distance=Math.hypot(at.x-target.x,at.z-target.z);
 const count=Math.max(1,Math.ceil(distance/8));
 for(let i=1;i<count;i++){
  const f=i/count;
  const top=world.surface(at.x+(target.x-at.x)*f,at.z+(target.z-at.z)*f);
  if(!finite(top)||top+3>at.y-distance*f*.59)return false;
 }
 return true;
}
function launchAt(world,{x,y,z}){
 const floor=world.surface(x,z);
 if(!finite(floor)||y<floor+8||!world.clearance({x,y,z},1.8,.34))return null;
 return {x,y,z};
}
export function createRoyaleInsertion(world){
 // A level flight over sampled rooftops; the exact jump is rechecked live.
 let y=-Infinity;
 for(let i=0;i<224;i++){
  const {x,z}=course(i/224),top=world.surface(x,z);
  if(!finite(top))return null;
  y=Math.max(y,top+MARGIN,world.surface(x,z,-1e6)+HEIGHT);
 }
 if(!finite(y))return null;
 const {x,z}=course(0);
 const fallback=launchAt(world,{x,y:y-3,z});
 return fallback?{world,y,elapsed:0,released:false,fallback}:null;
}
export function sampleRoyaleInsertion(route){
 const progress=clamp(route.elapsed/ROYALE_ORBIT.seconds,0,1);
 const {x,z,dx,dz}=course(progress),v=Math.hypot(dx,dz),fx=dx/v,fz=dz/v;
 const launch={x,y:route.y-3,z};
 return {x,y:route.y,z,fx,fz,heading:Math.atan2(-fx,-fz),progress,
  secondsLeft:Math.max(0,Math.ceil(ROYALE_ORBIT.seconds-route.elapsed)),
  target:route.target,
  inRange:!route.target||canGlideTo(launch,route.target),
  canJump:!route.released&&route.elapsed>=OPEN&&(!route.target||canGlideTo(launch,route.target))&&!!launchAt(route.world,launch),
  autoJump:!route.released&&(progress>=1||(route.releaseAt!=null&&route.elapsed>=route.releaseAt&&!!launchAt(route.world,launch)&&!!route.target&&canGlideTo(launch,route.target)))};
}
export function advanceRoyaleInsertion(route,dt){
 if(!route.released&&finite(dt)&&dt>0)route.elapsed=Math.min(ROYALE_ORBIT.seconds,route.elapsed+Math.min(dt,DELTA_LIMIT));
 return sampleRoyaleInsertion(route);
}
export function releaseRoyaleInsertion(route,sim){
 const shot=sampleRoyaleInsertion(route);
 if(route.released||(!shot.canJump&&!shot.autoJump)||sim.player.carId||sim.player.aircraftId)return false;
 const at=launchAt(route.world,{x:shot.x,y:shot.y-3,z:shot.z})??(shot.autoJump?route.fallback:null);
 if(!at)return false;
 const target=route.target&&canGlideTo(at,route.target)&&hasGlideCorridor(route.world,at,route.target)?route.target:undefined;
 if(route.target&&!target&&shot.progress<1)return false;
 const yaw=target?Math.atan2(at.x-target.x,at.z-target.z):Math.atan2(at.x-ROYALE_ORBIT.x,at.z-ROYALE_ORBIT.z);
 if(!deployRoyaleGlide(sim,at,yaw,target))return false;
 route.released=true;
 return true;
}
/** Short, fictional landing drill from a checked corridor in the same city world. */
export function beginRoyalePractice(world,sim){
 if(sim.player.carId||sim.player.aircraftId)return null;
 for(let i=0;i<32;i++){
  const angle=i*2.39996,r=i===0?0:18+i*2.7;
  const x=ROYALE_ORBIT.x+Math.cos(angle)*r,z=ROYALE_ORBIT.z+Math.sin(angle)*r;
  const y=world.surface(x,z);
  if(!finite(y)||!world.clearance({x,y:y+.05,z},1.8,.34))continue;
  if([[4,0],[-4,0],[0,4],[0,-4]].some(([dx,dz])=>{
   const h=world.surface(x+dx,z+dz);
   return !finite(h)||Math.abs(h-y)>.75||!world.clearance({x:x+dx,y:h+.05,z:z+dz},1.8,.34);
  }))continue;
  const target={x,y,z};
  for(const a of [0,Math.PI/2,Math.PI,-Math.PI/2]){
   const at=launchAt(world,{x:x+Math.sin(a)*53,y:y+33,z:z+Math.cos(a)*53});
   if(!at||!hasGlideCorridor(world,at,target))continue;
   // No landing-pin assistance here; the small offset invites manual correction.
   return deployRoyaleGlide(sim,at,a+.12,undefined)?target:null;
  }
 }
 return null;
}
function deployRoyaleGlide(sim,at,yaw,target){
 const p=sim.player,b=sim.body,access=sim.access;
 const before={x:p.x,z:p.z,speed:p.speed,heading:p.heading,y:b.y,yaw:b.yaw,
   grounded:b.grounded,vx:b.vx,vz:b.vz,vy:b.vy,parachute:access.parachute};
 Object.assign(p,{x:at.x,z:at.z,speed:9,heading:yaw});
 Object.assign(b,{y:at.y,yaw,grounded:false,vx:-Math.sin(yaw)*9,vz:-Math.cos(yaw)*9,vy:-3});
 access.parachute={packed:true,open:false};
 if(!access.execute({id:'parachute'})){
  Object.assign(p,{x:before.x,z:before.z,speed:before.speed,heading:before.heading});
  Object.assign(b,{y:before.y,yaw:before.yaw,grounded:before.grounded,vx:before.vx,vz:before.vz,vy:before.vy});
  access.parachute=before.parachute;
  return false;
 }
 Object.assign(access.parachute,{royale:true,steer:0,brake:0,target});
 return true;
}
/** Arcade glide physics, opt-in for Royale only. Camera look does not alter glide direction. */
export function stepRoyaleGlide(p,b,chute,intent,world,height,dt){
 const raw=(n)=>finite(n)?clamp(n,-1,1):0;
 const amount=1-Math.exp(-dt*7);
 let turn=raw(intent.x);
 const pitch=raw(intent.y);
 const target=chute.target;
 const auto=target&&Math.abs(turn)<.04&&Math.abs(pitch)<.04;
 const meters=target?Math.hypot(target.x-p.x,target.z-p.z):Infinity;
 if(auto&&meters>.05){
  const desired=Math.atan2(p.x-target.x,p.z-target.z);
  const delta=Math.atan2(Math.sin(b.yaw-desired),Math.cos(b.yaw-desired));
  turn=clamp(delta*2,-1,1);
 }
 chute.steer+=(turn-chute.steer)*amount;
 chute.brake+=(Math.max(0,-pitch)-chute.brake)*amount;
 const heading=b.yaw-chute.steer*(1.05+.48*chute.brake)*dt;
 // direction3 uses negative sin/cos, so right input decreases game yaw.
 b.yaw=Math.atan2(Math.sin(heading),Math.cos(heading));p.heading=b.yaw;
 const glide=auto?Math.min(9,meters*1.8):9+Math.max(0,pitch)*3.2-chute.brake*4.7;
 const vx=auto?(target.x-p.x)*glide/Math.max(.01,meters):-Math.sin(b.yaw)*glide;
 const vz=auto?(target.z-p.z)*glide/Math.max(.01,meters):-Math.cos(b.yaw)*glide;
 b.vx+=(vx-b.vx)*amount;b.vz+=(vz-b.vz)*amount;
 const q={x:p.x,y:b.y,z:p.z};
 world.move(q,b.vx*dt,b.vz*dt,height,0);
 p.x=q.x;p.z=q.z;p.speed=glide;
 const sink=-4.8-Math.max(0,pitch)*1.9+chute.brake*1.5;
 b.vy+=(sink-b.vy)*amount;
 const floor=world.surface(p.x,p.z,b.y+.02);
 b.y+=b.vy*dt;b.grounded=false;b.locomotion='fall';
 if(b.y>floor)return false;
 b.y=floor;b.vx=b.vy=b.vz=0;b.grounded=true;chute.open=false;p.speed=0;
 return true;
}
