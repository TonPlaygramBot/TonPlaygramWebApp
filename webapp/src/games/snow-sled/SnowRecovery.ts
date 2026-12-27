import type { SledFrame, SledRoute } from './SnowSledDriver';
export type RecoveryPhase='crashed'|'settled'|'rising'|'approaching'|'standing'|'repositioning'|'pushing'|'mounting'|'riding';
export interface RecoveryInput{stand?:boolean;push?:boolean;mount?:boolean;reverse?:boolean;approach?:boolean}
export interface SettledObservation{sled:{x:number;y:number;z:number};rider:{x:number;y:number;z:number};sledSpeed:number;riderSpeed:number;riderSupport?:{x:number;y:number;z:number}}
interface ProjectedRoute extends SledRoute{project(x:number,z:number):{s:number;lateral:number;distance:number}|null}
const dt=1/120;
const ramp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const finite=(...v:number[])=>v.every(Number.isFinite);
type WorldPoint={x:number;y:number;z:number};
type ApproachPath={points:WorldPoint[];lengths:number[];length:number;travel:number;moving:boolean};
/** Private game path through the validated existing snow ribbon. Not a
 * handoff-distance relaxation: a separated rider must walk to the sled. */
function routeApproach(route:ProjectedRoute,rider:WorldPoint,sled:WorldPoint,crashDistance:number):ApproachPath|null{
 if(!route.sampleWorld)return null;
 const start=route.project(rider.x,rider.z),dest=route.project(sled.x,sled.z);
 if(!start||!dest||!finite(start.s,start.lateral,dest.s,dest.lateral)||Math.abs(start.s-crashDistance)>25)return null;
 const base=route.sample(dest.s,dest.lateral);
 const back={x:base.x-base.tangentX*1.05,z:base.z-base.tangentZ*1.05};
 const end=route.project(back.x,back.z),startY=route.sampleWorld(rider.x,rider.z),endY=route.sampleWorld(back.x,back.z);
 if(!end||!startY||!endY||!finite(end.s,end.lateral,startY.y,endY.y))return null;
 const startP={x:rider.x,y:startY.y,z:rider.z},endP={x:back.x,y:endY.y,z:back.z};
 const n=Math.max(2,Math.ceil((Math.abs(end.s-start.s)+Math.abs(end.lateral-start.lateral))/.14));
 if(n>360)return null;
 const points:WorldPoint[]=[startP];
 for(let i=1;i<n;i++){
  const a=i/n,s=start.s+(end.s-start.s)*a,l=start.lateral+(end.lateral-start.lateral)*a;
  if(s<0||s>route.length||Math.abs(l)>route.widthAt(s)*.5)return null;
  const p=route.sample(s,l),ground=route.sampleWorld(p.x,p.z);
  if(!ground||!finite(p.x,p.y,p.z,ground.y)||Math.abs(p.y-ground.y)>.06)return null;
  points.push({x:p.x,y:ground.y,z:p.z});
 }
 points.push(endP);const lengths=[0];let length=0;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  if(!finite(d)||d>.3)return null;
  const mid=route.sampleWorld((a.x+b.x)/2,(a.z+b.z)/2);
  if(!mid||!finite(mid.y)||Math.abs(mid.y-(a.y+b.y)/2)>.08)return null;
  length+=d;lengths.push(length);
 }
 return length>0?{points,lengths,length,travel:0,moving:false}:null;
}
function approachReadout(path:ApproachPath){
 let i=1;while(i<path.lengths.length-1&&path.lengths[i]<path.travel)i++;
 const a=path.points[i-1],b=path.points[i],span=path.lengths[i]-path.lengths[i-1],t=span>0?ramp((path.travel-path.lengths[i-1])/span,0,1):1;
 return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z),travel:path.travel,length:path.length,moving:path.moving,complete:path.travel>=path.length};
}
/** Game-only recovery state: never advances a checkpoint or finishes while dismounted. World observations must be actual model origins, not rigid-body centres. */
export function createSnowRecovery(route:ProjectedRoute,crash:SledFrame,checkpointSpan:number){
 let phase:RecoveryPhase='crashed',frame={...crash,speed:0,lateralSpeed:0},timer=0,phaseTime=0,carry=0;
 let approach:ApproachPath|null=null;
 let sledPosition:{x:number;y:number;z:number}|null=null;
 let riderPosition:{x:number;y:number;z:number}|null=null;
 const finishLimit=route.length;
 function observe(o:SettledObservation){
  if(phase!=='crashed'||!finite(o.sled.x,o.sled.y,o.sled.z,o.rider.x,o.rider.y,o.rider.z,o.sledSpeed,o.riderSpeed)||o.sledSpeed<0||o.riderSpeed<0||Math.max(o.sledSpeed,o.riderSpeed)>.35)return false;
  const p=route.project(o.sled.x,o.sled.z),r=route.project(o.rider.x,o.rider.z);
  if(!p||!r||!finite(p.s,p.lateral,p.distance,r.s,r.lateral,r.distance)||p.s<0||p.s>finishLimit||Math.abs(p.s-crash.distance)>25||Math.abs(p.distance-Math.abs(p.lateral))>.12||r.distance>route.widthAt(r.s)*.5)return false;
  const terrain=route.sample(p.s,p.lateral),rTerrain=route.sample(r.s,r.lateral),support=o.riderSupport;
  let riderSupported=Math.abs(o.rider.y-rTerrain.y)<=.35;
  if(support){if(!finite(support.x,support.y,support.z))return false;const sp=route.project(support.x,support.z),surface=route.sampleWorld?.(support.x,support.z);riderSupported=Boolean(sp&&surface&&finite(sp.s,sp.lateral,sp.distance,surface.y)&&sp.distance<=route.widthAt(sp.s)*.5&&Math.hypot(support.x-o.rider.x,support.z-o.rider.z)<=1.65&&Math.abs(support.y-surface.y)<=.06);}
  const safe=Math.max(.12,terrain.width*.29-.28);
  if(Math.hypot(o.sled.x-terrain.x,o.sled.z-terrain.z)>.06||Math.abs(p.lateral)>safe||Math.abs(o.sled.y-terrain.y)>.20||!riderSupported)return false;
  if(Math.hypot(o.sled.x-o.rider.x,o.sled.z-o.rider.z)>2.3){if(!support)return false;approach=routeApproach(route,o.rider,o.sled,crash.distance);if(!approach)return false;}
  sledPosition={...o.sled};riderPosition={...o.rider};
  frame={...frame,distance:p.s,lateral:p.lateral,speed:o.sledSpeed,lateralSpeed:0,grounded:true,heightOffset:0,finished:false,landing:0,boundaryImpact:0,landingSpeed:0,lateralAcceleration:0,yawRate:0,slip:0,brake:0};
  phase='settled';phaseTime=0;return true;
 }
 function advance(seconds:number,input:RecoveryInput={}){
  if(!finite(seconds)||seconds<=0||phase==='riding')return snapshot();
  carry+=Math.min(seconds,.125);
  while(carry+1e-12>=dt&&phase!=='riding'){
   carry=Math.max(0,carry-dt);timer+=dt;phaseTime+=dt;frame.elapsed=crash.elapsed+timer;
   if(phase==='settled'&&input.stand){phase='rising';phaseTime=0;}
   else if(phase==='rising'&&phaseTime>=.8){phase=approach?'approaching':'standing';phaseTime=0;}
   else if(phase==='approaching'&&approach){
    approach.moving=Boolean(input.approach);if(approach.moving)approach.travel=Math.min(approach.length,approach.travel+dt*1.15);
    if(approach.travel>=approach.length){approach.moving=false;phase='standing';phaseTime=0;}
   }
   else if((phase==='standing'||phase==='pushing'||phase==='repositioning')&&input.reverse){phase='repositioning';frame.speed=0;frame.distance=Math.max(0,frame.distance-.9*dt);}
   else if((phase==='standing'||phase==='pushing'||phase==='repositioning')&&input.push){phase='pushing';frame.speed=ramp(frame.speed+dt*1.7,0,Math.min(2.6,Math.sqrt(Math.max(0,2*.6*(finishLimit-frame.distance)))));}
   else if(phase==='repositioning'){phase='standing';frame.speed=0;}
   else if(phase==='pushing'){frame.speed=Math.max(0,frame.speed-dt*.6);if(frame.speed<.04){phase='standing';frame.speed=0;phaseTime=0;}}
   if(phase==='pushing'&&input.mount&&frame.speed>=.65){phase='mounting';phaseTime=0;}
   if(phase==='pushing'||phase==='mounting'){
    const remaining=Math.max(0,finishLimit-frame.distance);
    // Allow physical push across the checkpoint; no checkpoint or finish credit until riding.
    const travel=Math.min(remaining,frame.speed*dt);
    frame.distance+=travel;
    if(travel<frame.speed*dt)frame.speed=0;
    if(phase==='mounting'){frame.speed=Math.max(0,frame.speed-dt*.12);if(frame.speed<.1){phase='standing';phaseTime=0;}else if(phaseTime>=.45){phase='riding';phaseTime=0;}}
   }
  }
  return snapshot();
 }
 function snapshot(){return {phase,frame:{...frame},phaseTime,elapsed:timer,sledPosition:sledPosition&&{...sledPosition},riderPosition:riderPosition&&{...riderPosition},approach:approach?approachReadout(approach):null}}
 return {observe,advance,snapshot};
}
