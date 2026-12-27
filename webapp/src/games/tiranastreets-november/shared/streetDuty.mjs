// Local street duty in the ongoing city simulation. Decisions use simulation
// seconds, never render frames. No actor references enter saves or snapshots.
import {actorVelocity, sweptVehicleConflict} from './trafficAwareness.mjs';
import {crowdNeighbors,crowdSteering,separateCrowd} from './crowdBehavior.mjs';

const shifts=new WeakMap(),visits=new WeakMap();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const facing=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const scratch={x:0,z:0};

function shift(n,time,dt=1){
 let m=shifts.get(n);
 if(!m||time<m.time||time-m.time>dt+1e-6){
  let seed=0;
  for(const c of n.id)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
  m={time,seed,scanAt:0,restUntil:0,yieldUntil:0,stalled:0,patient:null,help:0,pace:0,look:0};
  shifts.set(n,m);
 }
 m.time=time;
 return m;
}

// Guards keep their posted orientation. Only head and chest turn. A short
// attention span, different per actor, avoids staring at a stationary player.
export function noticePassersby(n,people,time,visible){
 const m=shift(n,time);
 if(time>=m.scanAt){
  m.scanAt=time+.3+.04*(m.seed%6);
  let nearest=5,look=null;
  for(const o of people){
   if(o===n||!(o.health>0)||o.motion==='drive'||o.carId||o.aircraftId||o.kind==='police')continue;
   const d=distance(n,o);
   if(d>=nearest||d<.25)continue;
   const yaw=angle(facing(n,o)-n.heading);
   if(Math.abs(yaw)>1.42||!visible(n,o))continue;
   nearest=d;look=clamp(yaw,-.82,.82);
  }
  m.look=look;
 }
 n.lookYaw=m.look??.31*Math.sin(time*.94+(m.seed%37));
}

function findPatient(n,people,time,visible,streetClear){
 let best=13,patient=null;
 for(const o of people){
  if(o.kind!=='civilian'||o.health>0||!(o.downUntil>time))continue;
  const d=distance(n,o);
  if(d>best||d===best&&(!patient||o.id>patient.id))continue;
  const v=visits.get(o);
  if(v&&time>=v.time&&(v.completeUntil>time||v.owner!==n&&time-v.time<.65))continue;
  if(!streetClear(n,o)||!visible(n,o))continue;
  patient=o;best=d;
 }
 return patient;
}

function stop(n,behavior,anim='idle'){
 n.behavior=behavior;n.anim=anim;n.speed=0;
}

function reverse(n,m,time){
 n.pathIndex=1-n.pathIndex;
 n.walkPlan=null;n.walkDetour=null;
 m.restUntil=time+.8+.13*(m.seed%8);
 m.stalled=0;m.pace=0;
}

// A single officer approaches the fallen civilian, checks in and then assists.
// Progress requires unbroken visible contact. The normal civilian respawn path
// remains the sole owner of revival, including when the officer is interrupted.
function checkPatient(n,m,people,time,dt,visible,streetClear){
 let patient=m.patient;
 if(patient&&(!people.includes(patient)||patient.health>0||patient.downUntil<=time||
   distance(n,patient)>15||!visible(n,patient)||!streetClear(n,patient))){
  m.patient=patient=null;
  m.help=0;
 }
 if(!patient&&time>=m.scanAt){
  m.scanAt=time+.3+(m.seed%5)*.035;
  m.patient=patient=findPatient(n,people,time,visible,streetClear);
  if(patient){m.restUntil=0;m.help=0;m.stalled=0;n.walkPlan=null;n.walkDetour=null;}
 }
 if(!patient)return null;
 const last=visits.get(patient);
 if(last&&last.owner!==n&&last.time<=time&&(time-last.time<.65||last.completeUntil>time)){
  m.patient=null;m.help=0;
  return null;
 }
 const job=last?.owner===n?last:{owner:n};
 visits.set(patient,job);job.time=time;
 const d=distance(patient,n);
 if(d>1.1){
  m.help=0;
  return {goal:patient,speed:Math.min(2.65,.85+(d-1.1)*1.45)};
 }
 n.heading=facing(n,patient);
 m.pace=0;
 m.help+=dt;
 if(m.help<1.1)stop(n,'check-in','check-in');
 else stop(n,'assist','assist');
 if(m.help>=4){
  patient.downUntil=Math.min(patient.downUntil,time+1);
  job.completeUntil=patient.downUntil;
  m.patient=null;m.help=0;m.restUntil=time+1.35;
 }
 return {stationary:true};
}

function crossingVehicle(n,goal,speed,vehicles,sizeOf){
 const d=Math.max(distance(n,goal),.01);
 scratch.x=(goal.x-n.x)*speed/d;scratch.z=(goal.z-n.z)*speed/d;
 let nearest=30,car;
 for(const c of vehicles){
  const gap=distance(n,c);
  if(gap>nearest)continue;
  const v=actorVelocity(c);
  if(v.x*v.x+v.z*v.z<.0625)continue;
  const size=sizeOf(c);
  if(sweptVehicleConflict(c,n,scratch,size.width*.5+.46,size.length*.5+.5,.9)){
   nearest=gap;car=c;
  }
 }
 return car;
}

export function footDuty(n,time,dt,people,vehicles,sizeOf,walkTo,visible,streetClear,canStand,walkClear){
 // A scheduled actor consumes its full pending dt. A gap longer than dt
 // means another behaviour interrupted this duty, cancelling partial care.
 const m=shift(n,time,dt);
 n.lookYaw=0;
 const aid=checkPatient(n,m,people,time,dt,visible,streetClear);
 if(aid?.stationary)return;
 const endpoint=n.path[n.pathIndex];
 if(!aid&&distance(n,endpoint)<.54)reverse(n,m,time);
 if(!aid&&time<m.restUntil){
  n.lookYaw=.65*Math.sin((m.restUntil-time)*3)*(m.seed%2?1:-1);
  stop(n,'look-around');
  return;
 }
 const target=aid?.goal||n.path[n.pathIndex];
 const cruise=aid?.speed??(1.31+(m.seed%9)*.041);
 const neighbors=crowdNeighbors(n,people,3.2);
 const plan=crowdSteering(n,target,cruise,neighbors);
 const car=crossingVehicle(n,plan.goal,plan.speed,vehicles,sizeOf);
 if(car)m.yieldUntil=time+.32;
 if(time<m.yieldUntil){
  m.pace=0;
  if(car)m.look=clamp(angle(facing(n,car)-n.heading),-.9,.9);
  n.lookYaw=m.look;
  stop(n,'yield');
  return;
 }
 const x=n.x,z=n.z;
 m.pace=Math.min(m.pace+dt*2.6,plan.speed);
 // Recheck the final step as well as the detour. A lateral adjustment may be
 // invalid even if the planned end point was on a clear strip of sidewalk.
 walkTo(plan.goal,m.pace);
 const moved=Math.hypot(n.x-x,n.z-z);
 if(moved>.001&&!canStand({x,z},n)){n.x=x;n.z=z;n.speed=0;n.walkPlan=null;}
 const previous={x:n.x,z:n.z};
 if(separateCrowd(n,neighbors,dt,.89)&&(!canStand(previous,n)||!walkClear(previous,n))){
  n.x=previous.x;n.z=previous.z;
 }
 n.behavior=aid?'approach-aid':plan.goal!==target?'pass':'patrol';
 if(!aid&&(n.role==='operacionale'||n.role==='plainclothes'||n.role==='shqiponja')){
  n.lookYaw=.5*Math.sin(time*.92+m.seed%23);
 }
 n.anim=n.speed<.04?'idle':n.speed>1.9?'run':'walk';
 if(n.speed<.04){
  m.stalled+=dt;
  if(m.stalled>1.5){
   if(m.patient){m.patient=null;m.help=0;m.scanAt=time+4;}
   reverse(n,m,time);
   stop(n,'reroute');
  }
 }else m.stalled=0;
}
