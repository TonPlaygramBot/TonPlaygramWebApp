import {circuitDistance,pointAhead} from './circuitMetrics.mjs';
import {kartPassingRoom} from './racingDimensions.mjs';
import {RACE_ITEM_RULES} from './raceItems.mjs';

// Local rivals use the same steering and shield inputs as the player. A
// freshly dropped trap still works at close range: seeing and reacting to
// it takes time. Do not swerve into a neighbour or across the next bend.
export function rivalHazard(r,near,track,racers,time,plannedLane,committed,laneCost){
 if(time<2||r.speed<5||r.airborne||r.wallContact||r.itemShield>0||r.tireDamage>0||
    r.collision>0||Math.cos(near.yaw-r.yaw)<.97)return;
 let closest,at;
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
  if(Math.min(Math.abs(lane-near.lane),Math.abs(lane-plannedLane))>1.32)continue;
  // Nearby parallel roads and folded parts of the same circuit can line
  // up in the XZ plane. Only consider the leg the driver can see.
  at??=circuitDistance(track,near);
  const delta=circuitDistance(track,trap)-at-ahead;
  if(Math.abs(delta-Math.round(delta/track.length)*track.length)>2.2)continue;
  if(!closest||ahead<closest.ahead||(ahead===closest.ahead&&lane<closest.lane))closest={ahead,lane};
 }
 if(!closest)return;
 const {ahead,lane}=closest;
 const end=pointAhead(track,near,ahead),mid=pointAhead(track,near,ahead*.5);
 if(Math.cos(end.yaw-near.yaw)<.999||Math.cos(mid.yaw-near.yaw)<.999)return;
 const current=r.aiLane??near.lane;
 if(!committed){
  const width=Math.min(near.width,track.points[mid.index].width??track.width,
    track.points[end.index].width??track.width);
  const room=kartPassingRoom(width,r.bodyWidth);
  const side=near.lane===lane?(r.slot%2?1:-1):Math.sign(near.lane-lane);
  for(const sign of [side,-side]){
   const route=Math.max(-room,Math.min(room,lane+1.52*sign));
   if((route-lane)*sign<1.3||laneCost(route)>=18)continue;
   // An escape needs steering time. Hold an existing correction until
   // the rear has cleared, even as the time to contact shrinks.
   const clearing=(current-lane)*sign>.7&&(near.lane-lane)*sign>.48;
   if(!clearing&&ahead<Math.max(6,r.speed*.54))continue;
   return {lane:route};
  }
 }
 if(r.raceItem==='shield'&&!r.itemUseHeld&&ahead<r.speed*.55&&Math.abs(lane-near.lane)<1.1)
  return {shield:true};
}
