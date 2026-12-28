import {ROUNDABOUTS} from './roundabouts.mjs';
import {roadsidePoint} from './streetSafety.mjs';
export function junctionPhase(site,time){
 const offset=Number(site.id)%8,phase=(time+offset)%28;
 return phase<12?'north-south':phase<14?'clear':phase<26?'east-west':'clear';
}
export function createTrafficOfficers(collide){
 return ROUNDABOUTS.flatMap(s=>{
  let p;for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
   p=roadsidePoint({x:s.x+Math.cos(angle)*(s.radius+7),z:s.z+Math.sin(angle)*(s.radius+7)},.5,true);
   if(p&&!collide?.({...p},.45))break;
   p=undefined;
  }
  return p?[{...p,id:`traffic-control-${s.id}`,kind:'police',role:'traffic-controller',junctionId:s.id,
   forceCharacter:'traffic_officer',motion:'idle',anim:'direct',heading:0,speed:0,health:100,weapon:null,downUntil:0}]:[];
 });
}
/** Meter incoming approaches, while cars already circulating can clear the ring. */
export function roundaboutGap(car,time){
 let gap=Infinity;
 for(const s of ROUNDABOUTS){
  const dx=car.x-s.x,dz=car.z-s.z,d=Math.hypot(dx,dz);
  if(d<s.radius+4||d>s.radius+36)continue;
  const fx=-Math.sin(car.heading),fz=-Math.cos(car.heading);
  if((-dx*fx-dz*fz)/d<.7)continue;
  const axis=Math.abs(dx)>Math.abs(dz)?'east-west':'north-south';
  if(junctionPhase(s,time)!==axis)gap=Math.min(gap,Math.max(0,d-s.radius-5-(car.d||4.5)/2));
 }
 return gap;
}
const junctions=new Map(ROUNDABOUTS.map(s=>[s.id,s]));
const queues=new WeakMap();
export function directTraffic(n,time,grid){
 if(n.diversion){
  const {gate}=n.diversion;
  let incoming,best=36;
  if(grid)for(const car of grid.near(gate.x,gate.z,36)){
   if(car.destroyed||car.burning||(!car.driver&&!car.npcDriver))continue;
   const dx=car.x-gate.x,dz=car.z-gate.z,d=Math.hypot(dx,dz);
   if(d>=best||dx*Math.sin(car.heading)+dz*Math.cos(car.heading)<.65*d)continue;
   incoming=car;best=d;
  }
  n.speed=0;
  n.behavior=incoming?'guide':'all-stop';
  n.anim=incoming?'direct':'signal-stop';
  if(incoming){
   const turn=Math.atan2(n.x-incoming.x,n.z-incoming.z)-n.heading;
   n.lookYaw=Math.atan2(Math.sin(turn),Math.cos(turn));
  }else n.lookYaw=.32*Math.sin(time*.85);
  return;
 }
 const s=junctions.get(n.junctionId);if(!s)return;
 const phase=junctionPhase(s,time);
 n.trafficPhase=phase;
 n.speed=0;
 if(phase==='clear'){
  // Face the last active approach throughout the clearance interval.
  n.behavior='all-stop';n.anim='signal-stop';n.lookYaw=0;
  return;
 }
 const axis=phase==='east-west'?Math.PI/2:0;
 let q=queues.get(n);
 if(!q||time<q.time||q.phase!==phase||time-q.time>=.35||q.near!==!!grid){
  const counts=[0,0];
  if(grid)for(const car of grid.near(s.x,s.z,s.radius+36)){
   if(car.destroyed||car.burning||(!car.driver&&!car.npcDriver&&!(car.speed>.1)))continue;
   const dx=car.x-s.x,dz=car.z-s.z,d=Math.hypot(dx,dz);
   if(d<s.radius+4||d>s.radius+36||(dx*Math.sin(car.heading)+dz*Math.cos(car.heading))/d<.7)continue;
   if((Math.abs(dx)>Math.abs(dz))!==(phase==='east-west'))continue;
   counts[(phase==='east-west'?dx:dz)>0?1:0]++;
  }
  // Keep a stable view when counts tie while cars enter and leave the ring.
  const side=counts[0]===counts[1]?(q?.side||0):Number(counts[1]>counts[0]);
  q={time,phase,side,near:!!grid,flow:counts[0]+counts[1]};
  queues.set(n,q);
 }
 n.heading=axis+q.side*Math.PI;
 n.behavior=q.flow?'guide':'observe';
 n.anim=q.flow?'direct':'idle';
 n.lookYaw=q.flow?.16*Math.sin(time*1.5):.55*Math.sin(time*.89+Number(s.id)%7);
}
