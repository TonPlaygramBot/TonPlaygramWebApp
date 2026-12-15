import {cityBranchRouteLabel,lastBranchGateDistance} from './cityBranchSprint.mjs';
import {markerAction, MAX_LINE_MARKERS} from './drivingLine.mjs';

// The shared road ends at Karl Topia until a physical branch gate is crossed.
// Never sample the first turn of the direct branch as a shared instruction.
const profiles=new WeakMap();
const step=4;
const angle=r=>Math.atan2(Math.sin(r),Math.cos(r));
const bearing=(r,p)=>angle(r.yaw-Math.atan2(p.x-r.x,p.z-r.z))*180/Math.PI;

function routeProfile(sampler,end){
 let cache=profiles.get(sampler);
 if(!cache)profiles.set(sampler,cache=new Map());
 if(cache.has(end))return cache.get(end);
 const sample=m=>sampler.sample(Math.min(end-.001,Math.max(0,m)));
 const turns=[],stations=[];
 // Measure the net bend over 16 m, keeping the strongest part of each
 // curve. This also handles many short edges around a single junction.
 for(let at=1;at<end;at+=2){
  const a=sample(at-8),b=sample(at+8),change=angle(b.yaw-a.yaw);
  if(Math.abs(change)<.43)continue;
  const prev=turns.at(-1);
  const speed=Math.min(27,Math.max(5.5,Math.sqrt(Math.min(a.width,b.width)*6.3/Math.abs(change))));
  if(prev&&prev.change*change>0&&at-prev.last<10){
   prev.last=at;
   if(Math.abs(change)<Math.abs(prev.change)-.001)continue;
   if(Math.abs(change)>Math.abs(prev.change)+.001)prev.start=at;
   prev.at=(prev.start+at)/2;
   prev.change=change;prev.speed=speed;
  }else turns.push({at,start:at,last:at,change,speed});
 }
 let first=0;
 for(let at=0;at<end;at+=step){
  const {x,z}=sample(at),a=sample(at-2),b=sample(at+2);
  let limit=Infinity,bend=false;
  while(turns[first]?.at<at-12)first++;
  for(let i=first;i<turns.length&&turns[i].at<=at+88;i++){
   const turn=turns[i],d=turn.at-at;
   if(d<=48)bend=true;
   if(d>=-2)limit=Math.min(limit,Math.sqrt(turn.speed**2+20*Math.max(0,d-4)));
  }
  stations.push({at,x,z,yaw:Math.atan2(b.x-a.x,b.z-a.z),limit,bend});
 }
 const profile={turns,stations};
 cache.set(end,profile);
 return profile;
}

// The two gates have different timing planes. A driver still approaching
// either gate must never be sent back for crossing the other's extended plane.
function splitWarning(plan,r,gates){
 const approach=plan.commonGates.at(-1);
 const travel=(r.velocityYaw??r.yaw)+(r.speed<0?Math.PI:0);
 const checkTravel=Math.abs(r.speed)>2.5&&!r.airborne&&!r.drifting;
 let missed=false,wrong=false;
 for(const gate of gates){
  const sampler=plan.samplers[gate.route];
  const at=sampler.project(r.x,r.z,approach.distance,gate.distance);
  const here=sampler.sample(at);
  const along=(r.x-gate.x)*gate.dx+(r.z-gate.z)*gate.dz;
  if(along>.25){missed=true;continue;}
  if(Math.hypot(r.x-here.x,r.z-here.z)>here.width*.5+1.5)continue;
  if(checkTravel&&Math.cos(travel-here.yaw)<-.58){wrong=true;continue;}
  return null;
 }
 if(wrong)return {cue:{kind:'wrong',label:'Wrong way',rotation:angle(r.yaw-Math.atan2(approach.dx,approach.dz))*180/Math.PI}};
 // Return to the last shared timing line. Both choices remain available.
 return {cue:{kind:'off',label:missed?'Missed gate':'Rejoin split',rotation:bearing(r,approach)}};
}

// The approach shows the remaining road length for each possible finish.
// After crossing the last shared gate, switch to live gate bearings and
// distances in the driver's coordinate system. HUD only, never picks a route.
export function sprintSplit(plan,driver,cue){
 const {racer:r,timing:t}=driver;
 const open=t.nextGate===plan.commonGates.length;
 if(t.route||t.finished||r.finished||r.disconnected||r.retired||r.waterRecovery||
    t.nextGate<plan.commonGates.length-1||(!open&&cue?.kind!=='gate')||
    cue?.kind==='off'||cue?.kind==='wrong'||![r.x,r.z,r.yaw].every(Number.isFinite))return;
 const approach=plan.commonGates.at(-1),fork=plan.fork;
 const at=open?fork.distance:approach.distance-cue.metres;
 const entry={x:fork.x,z:fork.z,yaw:Math.atan2(fork.x-approach.x,fork.z-approach.z)};
 const choices=plan.targets.map(gate=>({
  route:gate.route,label:cityBranchRouteLabel(gate.route).replace(/^Via /,''),
  rotation:bearing(open?r:entry,gate),
  metres:open?Math.hypot(gate.x-r.x,gate.z-r.z):plan.samplers[gate.route].length-at
 }));
 return {forkDistance:fork.distance-at,choices};
}

export function sprintGuidance(plan,driver){
 const r=driver.racer,t=driver.timing,gates=driver.gates;
 if(!gates.length||t.finished||r.disconnected||r.retired||r.finished||r.waterRecovery||
    ![r.x,r.z,r.yaw,r.speed].every(Number.isFinite))return null;
 if(gates.length===2)return splitWarning(plan,r,gates);
 const gate=gates[0],start=lastBranchGateDistance(plan,t);
 const sampler=driver.samplerFor(t.route),end=t.route?sampler.length:plan.fork.distance;
 const at=sampler.project(r.x,r.z,start,gate.distance);
 const here=sampler.sample(at),remaining=Math.max(0,gate.distance-at);
 const projection=(r.x-gate.x)*gate.dx+(r.z-gate.z)*gate.dz;
 // A missed gate requires another forward crossing. Point back to its
 // approach, not to a later gate or straight across the timing plane.
 if(remaining<.1&&projection>.25){
  const approach=sampler.sample(Math.max(start,gate.distance-10));
  return {cue:{kind:'off',label:'Missed gate',rotation:bearing(r,approach)}};
 }
 const rejoin=sampler.sample(Math.min(gate.distance,at+8));
 if(Math.hypot(r.x-here.x,r.z-here.z)>here.width*.5+1.5)
  return {cue:{kind:'off',label:'Rejoin',rotation:bearing(r,rejoin)}};
 const travel=(r.velocityYaw??r.yaw)+(r.speed<0?Math.PI:0);
 if(Math.abs(r.speed)>2.5&&!r.drifting&&!r.airborne&&Math.cos(travel-here.yaw)<-.58&&
    Math.cos(travel-sampler.sample(Math.max(start,at-5)).yaw)<-.28)
  return {cue:{kind:'wrong',label:'Wrong way',rotation:angle(r.yaw-here.yaw)*180/Math.PI}};
 const {turns,stations}=routeProfile(sampler,end);
 const finish=t.nextGate+1===driver.total;
 const turn=turns.find(b=>b.at>=at-2);
 const line={at,end,stations};
 if(turn&&turn.at-at<=Math.min(115,Math.max(40,r.speed*3.2))&&(!finish||remaining>12)){
  const direction=turn.change<0?'right':'left',metres=Math.max(0,turn.at-at);
  const label=(Math.abs(turn.change)>1.12?'Sharp ':'')+direction;
  return {line,cue:{kind:'corner',label,metres,direction}};
 }
 const look=sampler.sample(Math.min(gate.distance,at+Math.max(9,r.speed*.65)));
 return {line,cue:{kind:'gate',label:finish?'Finish':`Gate ${t.nextGate+1}/${driver.total}`,
    metres:remaining,rotation:bearing(r,look)}};
}

export function visitSprintLine(guide,racer,mode,visit){
 if(!guide?.line||mode==='off'||racer.reversing||racer.speed<-.1||racer.rollTime>0)return;
 const {at,end,stations}=guide.line,range=Math.min(end-at,Math.max(34,Math.min(92,32+racer.speed*1.65)));
 const first=Math.floor(at/step)+1;
 let cue;
 for(let i=first;i<stations.length&&i<first+MAX_LINE_MARKERS;i++){
  const station=stations[i],ahead=station.at-at;
  if(ahead>range||station.at>end-2)break;
  if(ahead<2)continue;
  const action=markerAction(racer.speed,station.limit);
  if(mode==='corners'&&!station.bend&&action==='follow')continue;
  visit(station,ahead,action,range);
  if(!cue&&ahead<=10)cue=action;
 }
 return cue;
}
