import {ROYALE_FOOT_MOTION} from '../street-career/playerCore.mjs';

// One match-owned snapshot, shared by all the runners in this decision.
// Velocities are measured from completed steps, including slides and stops.
// No actor gets a head start from being earlier in the simulation array.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const radius=1.05;
const ahead=.64;
const eye=actor=>({x:actor.x,z:actor.z,y:actor.y+1});

export class FootTraffic {
 constructor(){
  this.seats=Array.from({length:30},()=>({actor:null,x:0,z:0,y:0,vx:0,vz:0,active:false}));
  this.length=0;
 }
 sample(bots,sim,elapsed){
  this.length=bots.length+1;
  for(let i=0;i<this.length;i++){
   const local=i===bots.length,actor=local?sim.player:bots[i],seat=this.seats[i];
   const y=local?sim.body.y:actor.y;
   const active=actor.health>0&&Number.isFinite(actor.x)&&Number.isFinite(actor.z)&&Number.isFinite(y)&&(!local||sim.body.grounded&&!actor.carId&&!actor.aircraftId);
   const dx=actor.x-seat.x,dz=actor.z-seat.z;
   // Turi has already advanced over this interval. The AI seats still
   // contain the displacement completed in the preceding decision.
   const seconds=local?elapsed:this.elapsed;
   // Normal Royale sprinting exceeds the original 10 m/s cutoff.
   const reach=seconds*(local?ROYALE_FOOT_MOTION.sprint:10)+.001;
   const continuous=active&&seat.active&&seat.actor===actor&&Math.abs(seat.y-y)<1.2&&
    seconds>0&&dx*dx+dz*dz<=reach*reach;
   seat.vx=continuous?dx/seconds:0;
   seat.vz=continuous?dz/seconds:0;
   seat.x=actor.x;seat.z=actor.z;seat.y=y;
   seat.active=active;seat.actor=actor;
  }
  this.elapsed=elapsed;
  return this.seats[bots.length];
 }

 // Anticipate crossing feet, slowing for a crossing or turning out of a
 // face-to-face meeting. Exclude other levels, vehicles and hidden runners.
 plan(index,target,stride,world,cars){
  const self=this.seats[index],actor=self.actor;
  const angle=Math.atan2(target.z-self.z,target.x-self.x);
  const ux=Math.cos(angle),uz=Math.sin(angle),speed=stride/this.elapsed;
  let best=0,steer=0,yielding=false,look=0;
  for(let i=0;i<this.length;i++){
   const other=this.seats[i];
   if(i===index||!other.active||Math.abs(other.y-self.y)>1.1)continue;
   const x=other.x-self.x,z=other.z-self.z,d2=x*x+z*z;
   if(d2>25||x*ux+z*uz<-.12)continue;
   const vx=other.vx-speed*ux,vz=other.vz-speed*uz;
   const closing=-(x*vx+z*vz);
   if(closing<=0&&d2>radius*radius)continue;
   const t=clamp(closing/(vx*vx+vz*vz+.001),0,ahead);
   const px=x+vx*t,pz=z+vz*t;
   const distance=Math.hypot(px,pz);
   const risk=(1-distance/radius)*(1-.75*t/ahead);
   if(risk<=best||!world.clear(eye(self),eye(other),cars()))continue;
   // On crossing paths one actor keeps the original heading while the
   // other lets them through. Turi always keeps control of their own pace.
   const cross=other.vx*uz-other.vz*ux;
   const crossing=Math.abs(cross)>1.25;
   const priority=crossing&&i!==this.length-1&&i>index;
   if(priority&&t>.17)continue;
   const side=px*uz-pz*ux;
   const turn=crossing?Math.sign(cross):Math.abs(side)>.12?Math.sign(side):1;
   best=risk;
   steer=turn*risk*(crossing?.43:1.1);
   yielding=crossing;
   look=clamp(Math.atan2(x*uz-z*ux,x*ux+z*uz),-.65,.65);
  }
  const runner=actor.runner;
  // Dampen the return, not the initial reaction. Never steer on a stale
  // observation if the runner is no longer visible.
  if(best>0){
   if(steer*runner.steer>0&&Math.abs(runner.steer)>Math.abs(steer))
    steer+=(runner.steer-steer)*.42;
   actor.royaleNavigation=yielding?'yield':'pass';
   actor.royaleGlance=look;
  }
  runner.steer=steer;
  const scale=1-best*(yielding?.8:.48);
  return {heading:angle+steer,stride:stride*scale};
 }
}
