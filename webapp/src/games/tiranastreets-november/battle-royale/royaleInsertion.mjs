// A visual-only transport on a bounded, authored orbit above the chosen Tirana district.
// It never joins the vehicle fleet; the player is released into the same 3D world.
export const ROYALE_ORBIT=Object.freeze({x:-17,z:-78,rx:285,rz:238,seconds:34});
const START=-.72,OPEN=.9,HEIGHT=123,DELTA_LIMIT=.15,MARGIN=22;
const finite=Number.isFinite;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const ROOF_SAMPLE=.52, ROOF_LEVEL_TOLERANCE=.07, MIN_ROOF_RISE=3.6;
const roofSamples=[[0,0],[ROOF_SAMPLE,0],[-ROOF_SAMPLE,0],[0,ROOF_SAMPLE],[0,-ROOF_SAMPLE],
 [.37,.37],[-.37,.37],[.37,-.37],[-.37,-.37]];
/** Evaluate a stable standing point without moving the player or inventing support. */
function stableRoof(world,x,z,y,height=1.8){
 const ground=world.surface(x,z,-1e6);
 if(!finite(ground)||y-ground<MIN_ROOF_RISE)return false;
 return roofSamples.every(([dx,dz])=>Math.abs(world.surface(x+dx,z+dz)-y)<=ROOF_LEVEL_TOLERANCE)&&
   world.clearance({x,z,y:y+.025},height,.36);
}
const course=(t,orbit)=>{
 const a=START+t*2*Math.PI;
 return {x:orbit.x+orbit.rx*Math.cos(a),
   z:orbit.z+orbit.rz*Math.sin(a),dx:-orbit.rx*Math.sin(a),dz:orbit.rz*Math.cos(a)};
};
export function royaleDropUv(x,z,orbit=ROYALE_ORBIT){
 return [.5+(x-orbit.x)/(2*orbit.rx),.5+(z-orbit.z)/(2*orbit.rz)];
}
export function royaleDropPoint(u,v,orbit=ROYALE_ORBIT){
 if(!finite(u)||!finite(v))return null;
 const x=(u-.5)*2,z=(v-.5)*2;
 if(Math.hypot(x,z)>.93)return null;
 return {x:orbit.x+x*orbit.rx,z:orbit.z+z*orbit.rz};
}
export function selectRoyaleDropTarget(route,u,v){
 if(route.released||route.suspended)return false;
 const target=royaleDropPoint(u,v,route.orbit);
 if(!target)return false;
 const y=route.world.surface(target.x,target.z);
 if(!finite(y)||!route.world.clearance({...target,y:y+.05},1.8,.34))return false;
 const ground=route.world.surface(target.x,target.z,-1e6);
 // A rooftop must support the whole player. Reject narrow parapets and crowded peaks,
 // rather than growing their collision footprint or snapping to another location.
 const roof=y-ground>=MIN_ROOF_RISE;
 if(roof&&!stableRoof(route.world,target.x,target.z,y))return false;
 // Test the nearest viable windows first. Scanning in flight order paid
 // for another rooftop sweep each time the aircraft got a little closer.
 const landing={...target,y,...(roof?{roof:true}:{})},windows=[];
 for(let t=Math.max(OPEN,route.elapsed);;t=Math.min(t+.2,ROYALE_ORBIT.seconds)){
  const at={...course(t/ROYALE_ORBIT.seconds,route.orbit),y:route.y-3};
  const dist=Math.hypot(at.x-target.x,at.z-target.z);
  if(canGlideTo(at,landing))windows.push({at,dist,t});
  if(t>=ROYALE_ORBIT.seconds)break;
 }
 windows.sort((a,b)=>a.dist-b.dist);
 const best=windows.find(({at})=>launchAt(route.world,at)&&hasGlideCorridor(route.world,at,landing));
 if(!best)return false;
 route.target=landing;route.releaseAt=best.t;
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
export function createRoyaleInsertion(world,buildingId){
 // Keep the normal aircraft, speed, safe-door checks and manual pin controls.
 // Offset the ellipse so the stairs are in glide range on the first pass.
 const stairs=buildingId&&world.residentialRoofStairs?.find(r=>r.buildingId===buildingId);
 if(buildingId&&!stairs)return null;
 const orbit=stairs?Object.freeze({...ROYALE_ORBIT,x:stairs.start.x-172,z:stairs.start.z+32}):ROYALE_ORBIT;
 // A level flight over sampled rooftops; the exact jump is rechecked live.
 let y=-Infinity;
 for(let i=0;i<224;i++){
  const {x,z}=course(i/224,orbit),top=world.surface(x,z);
  if(!finite(top))return null;
  y=Math.max(y,top+MARGIN,world.surface(x,z,-1e6)+HEIGHT);
 }
 if(!finite(y))return null;
 const {x,z}=course(0,orbit);
 const fallback=launchAt(world,{x,y:y-3,z});
 if(!fallback)return null;
 const route={world,y,elapsed:0,released:false,fallback,orbit};
 if(stairs){
  if(!selectRoyaleDropTarget(route,...royaleDropUv(stairs.start.x,stairs.start.z,orbit)))return null;
  // A manual pin replaces the whole target, including the house label.
  route.target.terraceId=stairs.buildingId;
 }
 return route;
}
export function sampleRoyaleInsertion(route){
 const progress=clamp(route.elapsed/ROYALE_ORBIT.seconds,0,1);
 const {x,z,dx,dz}=course(progress,route.orbit),v=Math.hypot(dx,dz),fx=dx/v,fz=dz/v;
 const launch={x,y:route.y-3,z};
 const inRange=!route.target||(canGlideTo(launch,route.target)&&hasGlideCorridor(route.world,launch,route.target));
 const suspended=route.suspended===true;
 const canJump=!suspended&&!route.released&&route.elapsed>=OPEN&&inRange&&!!launchAt(route.world,launch);
 const dropSeconds=route.target&&route.releaseAt!=null?Math.max(0,Math.ceil(route.releaseAt-route.elapsed)):undefined;
 return {orbit:route.orbit,x,y:route.y,z,fx,fz,heading:Math.atan2(-fx,-fz),progress,
  secondsLeft:Math.max(0,Math.ceil(ROYALE_ORBIT.seconds-route.elapsed)),
  target:route.target,inRange,canJump,dropSeconds,suspended,
  autoJump:!suspended&&!route.released&&(progress>=1||(dropSeconds===0&&canJump))};
}
export function advanceRoyaleInsertion(route,dt){
 if(!route.suspended&&!route.released&&finite(dt)&&dt>0){
  const next=Math.min(ROYALE_ORBIT.seconds,route.elapsed+Math.min(dt,DELTA_LIMIT));
  // Sample the exact chosen door window even on slow frames. If that
  // window became blocked, subsequent ticks continue around the orbit.
  const t=route.releaseAt;
  route.elapsed=route.target&&t!=null&&route.elapsed<t&&t<=next?t:next;
 }
 return sampleRoyaleInsertion(route);
}
export function releaseRoyaleInsertion(route,sim){
 const shot=sampleRoyaleInsertion(route);
 if(route.released||(!shot.canJump&&!shot.autoJump)||sim.player.carId||sim.player.aircraftId)return false;
 const p=sim.player,b=sim.body,access=sim.access;
 const at=launchAt(route.world,{x:shot.x,y:shot.y-3,z:shot.z})??(shot.autoJump?route.fallback:null);
 if(!at)return false;
 const target=route.target&&canGlideTo(at,route.target)&&hasGlideCorridor(route.world,at,route.target)?route.target:undefined;
 if(route.target&&!target&&shot.progress<1)return false;
 const yaw=target?Math.atan2(at.x-target.x,at.z-target.z):Math.atan2(at.x-route.orbit.x,at.z-route.orbit.z);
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
 route.released=true;
 return true;
}
/** Arcade glide physics, opt-in for Royale only. Camera look does not alter glide direction. */
export function stepRoyaleGlide(p,b,chute,intent,world,height,dt){
 const raw=(n)=>finite(n)?clamp(n,-1,1):0;
 const amount=1-Math.exp(-dt*7);
 let turn=raw(intent.x);
 const pitch=raw(intent.y);
 // Turning or diving takes control for the rest of the drop. Letting go must not
 // silently steer the player off a roof they deliberately approached.
 if(Math.abs(turn)>.12||pitch>.12)delete chute.target;
 const target=chute.target;
 const auto=target&&Math.abs(turn)<.04;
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
 // Holding both chute handles gives enough braking control for a short roof.
 const glide=auto?Math.min(9,meters*1.8)*(1-.4*chute.brake):9+Math.max(0,pitch)*3.2-chute.brake*7.1;
 const vx=auto?(target.x-p.x)*glide/Math.max(.01,meters):-Math.sin(b.yaw)*glide;
 const vz=auto?(target.z-p.z)*glide/Math.max(.01,meters):-Math.cos(b.yaw)*glide;
 b.vx+=(vx-b.vx)*amount;b.vz+=(vz-b.vz)*amount;
 const sink=-4.8-Math.max(0,pitch)*1.9+chute.brake*1.5;
 b.vy+=(sink-b.vy)*amount;
 // Sweep forward AND down in capsule-sized increments. Checking only the
 // frame's final X/Z misses a roof crossed just before its opposite lip.
 const dx=b.vx*dt,dz=b.vz*dt,dy=b.vy*dt;
 const steps=Math.max(1,Math.ceil(Math.max(Math.hypot(dx,dz),Math.abs(dy))/.12));
 const q={x:p.x,y:b.y,z:p.z};
 b.grounded=false;b.locomotion='fall';p.speed=glide;
 for(let i=0;i<steps;i++){
  world.move(q,dx/steps,dz/steps,height,0,true);
  const floor=world.surface(q.x,q.z,q.y+.02);
  const nextY=q.y+dy/steps;
  if(nextY<=floor&&world.clearance({x:q.x,z:q.z,y:floor+.01},height,.34)){
   Object.assign(p,{x:q.x,z:q.z,speed:0});
   Object.assign(b,{y:floor,vx:0,vy:0,vz:0,grounded:true});
   chute.open=false;
   return true;
  }
  q.y=nextY;
 }
 Object.assign(p,{x:q.x,z:q.z});
 b.y=q.y;
 return false;
}
