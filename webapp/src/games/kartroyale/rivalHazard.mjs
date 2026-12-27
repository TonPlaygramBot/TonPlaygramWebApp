import {circuitDistance,pointAhead} from './circuitMetrics.mjs';
import {kartPassingRoom} from './racingDimensions.mjs';
import {RACE_ITEM_RULES} from './raceItems.mjs';

const CLEARANCE=1.3;

// Local rivals use the same steering and shield inputs as the player. A
// freshly dropped trap still works at close range: seeing and reacting to
// it takes time. Do not swerve into a neighbour or across the next bend.
export function rivalHazard(r,near,track,racers,time,plannedLane,committed,laneCost){
 if(time<2||r.speed<5||r.airborne||r.wallContact||r.itemShield>0||r.tireDamage>0||
    r.collision>0||Math.cos(near.yaw-r.yaw)<.97)return;
 let closest,at,visible;
 for(const owner of racers){
  const trap=owner.tireHazard;
  if(!trap||owner===r||owner.finished||owner.retired||owner.disconnected||
     trap.expiresAt<=time||trap.expiresAt-time>RACE_ITEM_RULES.hazardLifetime-.16||
     Math.abs(trap.y-(r.groundY||0))>1||!track.points[trap.index])continue;
  const dx=trap.x-r.x,dz=trap.z-r.z;
  const c=Math.cos(near.yaw),s=Math.sin(near.yaw);
  const ahead=dx*s+dz*c;
  if(ahead<=0||ahead>Math.min(34,8+1.2*r.speed)||time+ahead/r.speed>=trap.expiresAt)continue;
  const lane=near.lane-dx*c+dz*s;
  // Nearby parallel roads and folded parts of the same circuit can line
  // up in the XZ plane. Only consider the leg the driver can see.
  at??=circuitDistance(track,near);
  const delta=circuitDistance(track,trap)-at-ahead;
  if(Math.abs(delta-Math.round(delta/track.length)*track.length)>2.2)continue;
  const end=pointAhead(track,near,ahead),mid=pointAhead(track,near,ahead*.5);
  if(Math.cos(end.yaw-near.yaw)<.999||Math.cos(mid.yaw-near.yaw)<.999)continue;
  // A trap outside our current path can still occupy an escape lane.
  const hazard={ahead,lane,width:Math.min(track.points[mid.index].width??track.width,
    track.points[end.index].width??track.width)};
  (visible??=[]).push(hazard);
  if(Math.min(Math.abs(lane-near.lane),Math.abs(lane-plannedLane))>1.32)continue;
  if(!closest||ahead<closest.ahead||(ahead===closest.ahead&&lane<closest.lane))closest=hazard;
 }
 if(!closest)return;
 const {ahead,lane}=closest;
 const current=r.aiLane??near.lane;
 const shield=r.raceItem==='shield'&&!r.itemUseHeld&&ahead<r.speed*.55&&Math.abs(lane-near.lane)<1.1;
 if(!committed){
  // Traps closer together than one steering manoeuvre need a common
  // line. Reconsider more distant ones when there's time to turn again.
  const turnDistance=Math.max(6,r.speed*.54);
  const cluster=visible.filter(o=>Math.abs(o.ahead-ahead)<=turnDistance);
  const width=cluster.reduce((width,o)=>Math.min(width,o.width),near.width);
  const room=kartPassingRoom(width,r.bodyWidth);
  // The wheels turn before the chassis moves. Keep the previous escape
  // side while it still clears this cluster and the traffic sweep below.
  const previous=r.input?.aiEvading?r.input.aiPassLane-lane:0;
  const turning=Math.abs(previous)>=CLEARANCE?Math.sign(previous):0;
  const side=turning||Math.sign(near.lane-lane)||(r.slot%2?1:-1);
  for(const sign of [side,-side]){
   const route=Math.max(-room,Math.min(room,lane+1.52*sign));
   if((route-lane)*sign<CLEARANCE||cluster.some(o=>Math.abs(route-o.lane)<CLEARANCE)||
      laneCost(route)>=18)continue;
   // Too late to start a new turn. Keep an existing one, but still
   // use a shield if the chassis hasn't moved far enough to be safe.
   const clearing=(current-lane)*sign>.7&&(near.lane-lane)*sign>.48;
   if(ahead<turnDistance&&!clearing&&(turning!==sign||shield))continue;
   return {lane:route};
  }
 }
 // Keep nitro in reserve even if traffic denies both routes. Use only
 // an available shield when the trap is about to reach the tyres.
 return {shield};
}
