// A visual-only transport on a bounded, authored orbit around central Tirana.
// It never joins the vehicle fleet; the player is released into the same 3D world.
export const ROYALE_ORBIT=Object.freeze({x:-17,z:-78,rx:285,rz:238,seconds:52});
const START=-.72,OPEN=1.25,HEIGHT=148,DELTA_LIMIT=.15,MARGIN=22;
const finite=Number.isFinite;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const course=(t)=>{
 const a=START+t*2*Math.PI;
 return {x:ROYALE_ORBIT.x+ROYALE_ORBIT.rx*Math.cos(a),
   z:ROYALE_ORBIT.z+ROYALE_ORBIT.rz*Math.sin(a),dx:-ROYALE_ORBIT.rx*Math.sin(a),dz:ROYALE_ORBIT.rz*Math.cos(a)};
};
function launchAt(world,{x,y,z}){
 const floor=world.surface(x,z);
 if(!finite(floor)||y<floor+8||!world.clearance({x,y,z},1.8,.34))return null;
 return {x,y,z};
}
export function createRoyaleInsertion(world){
 // A level flight over sampled rooftops; the exact jump is rechecked live.
 let y=-Infinity;
 for(let i=0;i<40;i++){
  const {x,z}=course(i/40),top=world.surface(x,z);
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
  canJump:!route.released&&route.elapsed>=OPEN&&!!launchAt(route.world,launch),
  autoJump:!route.released&&progress>=1};
}
export function advanceRoyaleInsertion(route,dt){
 if(!route.released&&finite(dt)&&dt>0)route.elapsed=Math.min(ROYALE_ORBIT.seconds,route.elapsed+Math.min(dt,DELTA_LIMIT));
 return sampleRoyaleInsertion(route);
}
export function releaseRoyaleInsertion(route,sim){
 const shot=sampleRoyaleInsertion(route);
 if(route.released||(!shot.canJump&&!shot.autoJump)||sim.player.carId||sim.player.aircraftId)return false;
 const p=sim.player,b=sim.body,access=sim.access;
 const at=launchAt(route.world,{x:shot.x,y:shot.y-3,z:shot.z})??(shot.autoJump?route.fallback:null);
 if(!at)return false;
 const yaw=Math.atan2(at.x-ROYALE_ORBIT.x,at.z-ROYALE_ORBIT.z);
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
 Object.assign(access.parachute,{royale:true,steer:0,brake:0});
 route.released=true;
 return true;
}
/** Arcade glide physics, opt-in for Royale only. Camera look does not alter glide direction. */
export function stepRoyaleGlide(p,b,chute,intent,world,height,dt){
 const raw=(n)=>finite(n)?clamp(n,-1,1):0;
 const amount=1-Math.exp(-dt*7);
 chute.steer+=(raw(intent.x)-chute.steer)*amount;
 const pitch=raw(intent.y);
 chute.brake+=(Math.max(0,-pitch)-chute.brake)*amount;
 const heading=b.yaw-chute.steer*(1.05+.48*chute.brake)*dt;
 // direction3 uses negative sin/cos, so right input decreases game yaw.
 b.yaw=Math.atan2(Math.sin(heading),Math.cos(heading));p.heading=b.yaw;
 const glide=9+Math.max(0,pitch)*3.2-chute.brake*4.7;
 b.vx+=(-Math.sin(b.yaw)*glide-b.vx)*amount;
 b.vz+=(-Math.cos(b.yaw)*glide-b.vz)*amount;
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
