import {kartPassingRoom,KART_WIDTH,KART_LENGTH} from './racingDimensions.mjs';
import {circuitDistance,sampleCircuitDistance,pointAhead} from './circuitMetrics.mjs';
import {footprintRadius} from './collisions.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
/** Recover a jammed AI behind its current position into unoccupied road space.
 * Never move it forward or award a checkpoint. Staggered distances avoid a pack
 * of recovering rivals all selecting the same centre-line position. */
export function aiRecoveryPose(r,near,track,racers,local=false,slots){
 const at=circuitDistance(track,near),stagger=(r.slot%6)*2.5;
 const traffic=local?recoveryTraffic(r,racers,slots):null;
 const side=r.slot%2?1:-1;
 for(const back of [4,10,18]){
  const retreat=back+stagger;
  if(local&&retreat>track.length/4)break;
  const point=sampleCircuitDistance(track,at-back-stagger);
  if(local){
   const slot=clearLane(r,track,point,point.index,retreat,[side,0,-side],traffic);
   if(slot)return slot;
   continue;
  }
  // Preserve the server's original proximity test and input shape.
  const width=track.points[point.index].width??track.width,room=kartPassingRoom(width,r.bodyWidth);
  for(const lane of [side*room,0,-side*room]){
   const x=point.x-Math.cos(point.yaw)*lane,z=point.z+Math.sin(point.yaw)*lane;
   if(racers.some(o=>o!==r&&!o.finished&&!o.disconnected&&Math.hypot(o.x-x,o.z-z)<((r.bodyLength||KART_LENGTH)+(o.bodyLength||KART_LENGTH))*.5+1))continue;
   return {x,z,yaw:point.yaw,index:point.index,lane};
  }
 }
 return null;
}

function clearLane(r,track,point,index,back,order,traffic){
 const width=Math.min(track.points[index].width??track.width,
   track.points[(index+1)%track.points.length].width??track.width);
 const room=kartPassingRoom(width,r.bodyWidth);
 for(const side of order){
  const lane=side*room;
  const x=point.x-Math.cos(point.yaw)*lane,z=point.z+Math.sin(point.yaw)*lane;
  const slot={x,z,yaw:point.yaw,index,lane,back,bodyWidth:r.bodyWidth,bodyLength:r.bodyLength};
  if(!occupied(slot,traffic))return slot;
 }
 return null;
}

function recoveryTraffic(r,racers,slots){
 const traffic=[];
 for(const other of racers){
  if(r===other||other.finished||other.retired||other.disconnected)continue;
  traffic.push(slots?.get(other)??other);
 }
 return traffic;
}

// A stationary kart needs a clear landing and a short window to pull away.
// Test the whole approach segment. A fast kart can pass through the slot
// between its current and predicted positions.
function occupied(slot,traffic){
 for(const other of traffic){
  const heading=other.velocityYaw??other.yaw;
  const travel=(other.speed||0)*.6;
  const vx=Math.sin(heading)*travel,vz=Math.cos(heading)*travel;
  const dx=other.x-slot.x,dz=other.z-slot.z;
  const t=travel?clamp(-(dx*vx+dz*vz)/(travel*travel),0,1):0;
  const x=dx+t*vx,z=dz+t*vz,d=Math.hypot(x,z);
  if(d<.01)return true;
  const clearance=footprintRadius(slot,x/d,z/d)+footprintRadius(other,x/d,z/d)+.3;
  if(d<clearance)return true;
 }
 return false;
}

/** Local circuit recovery. Prefer the usual centre reset and try both sides
 * at the same station before sacrificing any distance. Never search ahead. */
export function playerRecoveryPose(r,track,traffic){
 const anchor=track.points[r.index];
 const at=circuitDistance(track,{index:r.index,x:anchor.x,z:anchor.z});
 const side=(r.z-anchor.z)*Math.sin(anchor.yaw)-(r.x-anchor.x)*Math.cos(anchor.yaw)>=0?1:-1;
 for(const back of [0,4,8,12,18,24]){
  if(back>track.length/4)break;
  const point=back?sampleCircuitDistance(track,at-back):anchor;
  const index=back?point.index:r.index;
  const slot=clearLane(r,track,point,index,back,[0,side,-side],traffic);
  if(slot)return slot;
 }
 return null;
}

// Plan from one pre-step snapshot, including the already chosen AI retreats.
// A second simultaneous request must also respect the first reservation.
export function planLocalRecoveries(racers,inputs,track,time,slots){
 for(let i=0;i<racers.length;i++){
  const r=racers[i];
  if(r.ai||r.finished||r.retired||r.disconnected||inputs[i]?.recover!==true||time-(r.recoveryAt??-10)<3)continue;
  slots??=new Map();
  const traffic=recoveryTraffic(r,racers,slots);
  slots.set(r,playerRecoveryPose(r,track,traffic));
 }
 return slots;
}

// If already nose-to-tail, the kart cannot turn far enough before contact.
// Make a short run-up using the regular reverse pedal, only on empty road.
function canBackUp(r,near,track,racers,lead){
 if(r.airborne||Math.abs(lead.other.speed)>.35||lead.ahead>=9||lead.ahead<=0||
    !(r.reversing||r.aiStuckTime>.4)||r.speed>.3||Math.cos(r.yaw-near.yaw)<.993)return false;
 const back=pointAhead(track,near,-(10-lead.ahead));
 if(Math.cos(back.yaw-near.yaw)<.993||
    Math.abs(near.lane)+1.35>(track.points[back.index].width??track.width)*.5)return false;
 for(const o of racers){
  if(o===r||o===lead.other||o.finished||o.retired||o.disconnected)continue;
  const dx=o.x-r.x,dz=o.z-r.z;
  const ahead=dx*Math.sin(r.yaw)+dz*Math.cos(r.yaw);
  if(ahead<2&&ahead>lead.ahead-13-Math.abs(o.speed)*1.6&&
     Math.abs(dx*Math.cos(r.yaw)-dz*Math.sin(r.yaw))<3)return false;
 }
 return true;
}

// Keep the standard corner planner for turns sharper than about 24 degrees.
const SLOW_PASS_MIN_COS=.91;

// A stopped kart can look a full lane off-centre from the approaching
// kart's tangent. Locate each stopped driver on its own piece of road,
// including the neighbours that can block one or both ways around it.
function stoppedPosition(r,near,track,car){
 const {other}=car;
 if(car.ahead< -6||car.ahead>=28||Math.abs(other.speed)>=3||other.airborne)return car;
 // Parallel streets, overpasses and hairpin exits aren't the same lane.
 if(!track.points[other.index]||Math.abs((other.groundY||0)-(r.groundY||0))>2.5)return car;
 const station=circuitDistance(track,other);
 const gap=station-circuitDistance(track,near);
 const ahead=gap-Math.round(gap/track.length)*track.length;
 if(Math.abs(ahead-car.ahead)>2)return car;
 const p=sampleCircuitDistance(track,station);
 if(Math.cos(p.yaw-near.yaw)<SLOW_PASS_MIN_COS)return car;
 const lane=(other.z-p.z)*Math.sin(p.yaw)-(other.x-p.x)*Math.cos(p.yaw);
 return {...car,lane,ahead,predictedLane:lane,roadYaw:p.yaw};
}

// A stopped driver needs a complete, low-speed pass. The smoothed aim lane
// can clear the obstacle several metres before the actual front wheels do.
function slowPass(r,near,track,racers,traffic,time,room){
 // Allow the standing grid to launch before treating slow karts as stopped.
 if(time<1||Math.cos(r.yaw-near.yaw)<.78||!traffic.some(o=>Math.abs(o.other.speed)<3))return;
 const passing=r.aiPassUntil>time;
 const field=traffic.map(car=>stoppedPosition(r,near,track,car));
 let obstacle;
 for(const car of field){
  if(car.roadYaw===undefined||car.ahead<=(passing?-4:0)||car.ahead>=26||
     Math.abs(car.lane-near.lane)>car.width+(passing?1:0))continue;
  if(!obstacle||Math.abs(car.ahead)<Math.abs(obstacle.ahead))obstacle=car;
 }
 if(!obstacle)return;
 const distance=Math.max(6,obstacle.ahead+4);
 let bend=0;
 for(const ahead of [distance/2,Math.max(0,obstacle.ahead),distance]){
  const p=pointAhead(track,near,ahead);
  if(Math.cos(p.yaw-near.yaw)<SLOW_PASS_MIN_COS)return;
  const turn=Math.sin(p.yaw-near.yaw);
  if(Math.abs(turn)>Math.abs(bend))bend=turn;
  room=Math.min(room,kartPassingRoom(track.points[p.index].width??track.width,r.bodyWidth));
 }
 // Match the narrowing allowance used on moving passes. Keep 30 cm of
 // shoulder, including on the 5.89 m stretches between intersections.
 room=Math.min(2.2,room+PASS_MARGIN);
 const clearance=footprintRadius(obstacle.other,Math.cos(obstacle.roadYaw),-Math.sin(obstacle.roadYaw))+
   (r.bodyWidth||KART_WIDTH)*.5+.18;
 // A kart emerging from a tight bend can still be crossing the road.
 // Choose the side its motion will carry it to before trying to straighten.
 const lateral=-Math.sin((r.velocityYaw??r.yaw)-near.yaw);
 const crossing=obstacle.ahead>8&&Math.abs(lateral)>.45&&Math.abs(r.yawRate)>.5;
 const preferred=crossing?near.lane+lateral*r.speed*.45:passing?r.aiPassLane:near.lane;
 // From directly behind, the outside line needs less steering to pull out.
 // Keep the chosen side once alongside, even if the road changes direction.
 const side=Math.abs(preferred-obstacle.lane)<.12&&Math.abs(bend)>.05?Math.sign(bend):
   preferred>=obstacle.lane?1:-1;
 for(const sign of [side,-side]){
  const lane=clamp(obstacle.lane+sign*(clearance+.25),-room,room);
  if((lane-obstacle.lane)*sign<clearance)continue;
  // Don't cross a side-by-side driver or cut off a faster kart from behind.
  if(field.some(o=>o!==obstacle&&o.ahead<distance+3&&
    o.ahead+Math.max(0,o.other.speed-r.speed)*.8> -o.gap-2.5&&
    Math.min(o.lane,o.predictedLane)<Math.max(near.lane,lane)+o.width&&
    Math.max(o.lane,o.predictedLane)>Math.min(near.lane,lane)-o.width))continue;
  const gap=(near.lane-obstacle.lane)*sign;
  if(gap<-.1&&obstacle.ahead<7)continue;
  // Leave turning room instead of accelerating through a stopped kart.
  // Hold the brakes on a tight landing, then steer once the tyres grip.
  const tight=obstacle.ahead>0&&obstacle.ahead<7&&gap<.1&&r.yawRate*sign>-.15;
  if(tight||r.airborne||r.speed<0){
   const reverse=canBackUp(r,near,track,racers,obstacle);
   return {lane:near.lane,aiPassLane:lane,aiPassUntil:time+.4,speedLimit:0,
     blocked:true,boostSafe:false,slowPass:true,reverse};
  }
  // Wait until the other kart falls behind before accelerating out.
  const speedLimit=gap<clearance?Math.max(6,obstacle.ahead-.5):obstacle.ahead>0?8:13;
  return {lane,aiPassLane:lane,aiPassUntil:time+.4,speedLimit,blocked:false,boostSafe:false,slowPass:true};
 }
 // No exit this frame. Abandon the old pass commitment and queue on
 // the physical lane until a fresh sweep finds enough room.
 if(obstacle.ahead>0&&Math.abs(near.lane-obstacle.lane)<clearance){
  const speedLimit=Math.max(0,obstacle.other.speed)+Math.max(0,obstacle.ahead-5);
  return {lane:near.lane,aiPassLane:near.lane,aiPassUntil:time,speedLimit,
    blocked:speedLimit<.5,boostSafe:false,slowPass:true};
 }
}

export const PASS_SECONDS=1.35;
const PASS_MARGIN=.15, TRAFFIC_LOOKAHEAD=.45;

// On a shallow bend a driver holding the wheel straight can drift across
// one passing lane even though the two karts are currently parallel.
// Compare the leader's projected position with the road at the end of
// our lane change. Keep the ordinary short-horizon checks on sharp turns.
function passingLaneForecast(track,near,leader){
 const other=leader.other;
 if(!leader.parallel||Math.abs(other.yawRate||0)>.1)return;
 const travel=other.speed*PASS_SECONDS;
 const end=pointAhead(track,near,leader.ahead+travel);
 const heading=other.velocityYaw??other.yaw;
 if(Math.cos(end.yaw-heading)<.995)return;
 const x=other.x+Math.sin(heading)*travel,z=other.z+Math.cos(heading)*travel;
 const projected=(z-end.z)*Math.sin(end.yaw)-(x-end.x)*Math.cos(end.yaw);
 // Ignore centimetre-scale map jitter and a heading that would already
 // put the driver off the road by then.
 if(Math.abs(projected)<.05||Math.abs(projected-leader.lane)<.05||
    Math.abs(projected)>(track.points[end.index].width??track.width)/2)return;
 return projected;
}

/** Evaluate both passing lanes before committing. Every rival sees the same
 * pre-step field; no player-distance speed boost or teleporting catch-up. */
export function planRacecraft(r,near,racers,time,defensiveSide=0,allowNewPass=true,seekTow=false,preferredLane,circuit){
 const room=kartPassingRoom(near.width,r.bodyWidth),s=Math.sin(near.yaw),c=Math.cos(near.yaw);
 const traffic=racers.filter(o=>o!==r&&!o.finished&&!o.retired&&!o.disconnected).map(o=>{
  const dx=o.x-r.x,dz=o.z-r.z;
  const lane=near.lane-dx*c+dz*s;
  // Predict a short cut-in using the actual velocity direction, not just heading.
  const heading=(o.velocityYaw??o.yaw)-near.yaw;
  const predictedLane=o.speed>5&&Math.cos(heading)>.8?lane-Math.sin(heading)*o.speed*TRAFFIC_LOOKAHEAD:lane;
  // On a 6.2 m straight a wide kart has 1.87 m of passing room. The
  // usual lane-change buffer can consume all of that even when both karts
  // run parallel. Measure their actual tyres, keeping a 15 cm margin.
  // Keep the full buffer for cut-ins, rear traffic and the standing grid.
  const ahead=dx*s+dz*c;
  const parallel=circuit&&time>=1&&ahead>0&&ahead<32&&o.speed>=3&&!o.airborne&&!r.airborne&&
    Math.cos(heading)>.995&&Math.abs(predictedLane-lane)<.35;
  const width=parallel?footprintRadius(o,c,-s)+footprintRadius(r,c,-s)+PASS_MARGIN:
    ((r.bodyWidth||KART_WIDTH)+(o.bodyWidth||KART_WIDTH))*.5+.35;
  return {other:o,ahead,lane,predictedLane,
   gap:((r.bodyLength||KART_LENGTH)+(o.bodyLength||KART_LENGTH))*.5,
   width,parallel};
 }).filter(o=>o.ahead> -Math.max(10,o.gap + 2.5 + (o.other.speed-r.speed)*.7) && o.ahead<55);
 if(circuit){
  const pass=slowPass(r,near,circuit,racers,traffic,time,room);
  if(pass)return pass;
 }
 // While over a jump, keep the full airborne clearance and hold the
 // physical lane. A steering target left over from takeoff can drift
 // back towards the other kart before we have grip to change lanes.
 const jumping=circuit&&r.airborne&&r.jumpCooldown>time;
 const current=clamp(jumping?near.lane:r.aiLane??near.lane,-room,room);
 const leader=traffic.filter(o=>o.ahead>0&&Math.abs(o.lane-current)<o.width).sort((a,b)=>a.ahead-b.ahead)[0];
 // Evaluate the swept lane-change corridor, not only the destination lane.
 // A fast rival can cover several metres while our steering rack blends over.
 const laneCost=(candidate,beside)=>{
  let cost=Math.abs(candidate-current)*.25;
  for(const o of traffic){
   if(o===beside)continue;
   const low=Math.min(current,candidate)-o.width,high=Math.max(current,candidate)+o.width;
   const crossing=o.lane>=low&&o.lane<=high;
   const predictedCrossing=Math.min(o.lane,o.predictedLane)<=high &&
     Math.max(o.lane,o.predictedLane)>=low;
   const relativeSpeed=o.other.speed-r.speed;
   const predictedAhead=o.ahead+relativeSpeed*.7;
   if(crossing&&Math.abs(o.ahead)<o.gap+2.5)cost+=100;
   // Rear traffic is a lane-change hazard even when still farther than 8 m.
   if(o.ahead<0&&(crossing||predictedCrossing)&&predictedAhead>-o.gap-2.5&&relativeSpeed>1)cost+=100;
   if(Math.abs(o.lane-candidate)<o.width&&o.ahead>0)cost+=Math.max(0,32-o.ahead)*2;
   if(Math.abs(o.predictedLane-candidate)<o.width&&o.ahead>o.gap+2.5&&o.ahead<20)cost+=12;
  }
  return cost;
 };
 let lane=clamp(preferredLane??(r.slot%2?1:-1)*Math.min(room,.65),-room,room),commit=r.aiPassUntil||0;
 if(commit>time){
  lane=clamp(r.aiPassLane??current,-room,room);
  // Hysteresis must never make the AI insist on a pass after the gap closes.
  if(Math.abs(lane-current)>.15&&laneCost(lane)>=80){lane=current;commit=time;}
 }
 // On an open straight the local sprinter can choose a short tow before
 // pulling out. Only follow a stable leader at a similar speed. The same
 // collision and braking checks still apply throughout the manoeuvre.
 const towing=seekTow && allowNewPass && commit<=time && leader &&
    r.speed>13 && !r.airborne && !r.wallContact && !(r.collision>0) &&
    !(r.draftCooldown>0) && !(r.turbo>0) && (r.slipstream||0)<1.2 &&
    leader.ahead>9 && leader.ahead<16 && Math.abs(leader.other.speed-r.speed)<2 &&
    !leader.other.airborne && !leader.other.braking && Math.cos(leader.other.yaw-r.yaw)>.97 &&
    Math.abs(leader.lane-leader.predictedLane)<.9 && laneCost(leader.lane)<80;
 if(towing)lane=clamp(leader.lane,-room,room);
 else if(allowNewPass&&commit<=time&&leader&&leader.other.speed<r.speed+2){
  // Include a modest clearance lane: on wide roads a safe pass need not swerve
  // all the way to the barrier. Stable sorting supplies deterministic ties.
  const clearance=leader.width+.3;
  const candidates=[clamp(leader.lane-clearance,-room,room),clamp(leader.lane+clearance,-room,room),-room,room,0];
  const forecast=passingLaneForecast(circuit,near,leader);
  const choices=[...new Set(candidates)].map(candidate=>{
   // This is a preference between viable lines. The existing swept-path
   // checks still veto a blocked lane or an approaching rear kart.
   // Prefer a side without pushing the chosen line closer to the kerb.
   const loss=forecast===undefined?0:Math.max(0,forecast*Math.sign(candidate-leader.lane));
   return {lane:candidate,cost:laneCost(candidate)+loss};
  }).sort((a,b)=>a.cost-b.cost);
  if(choices[0].cost<18){lane=choices[0].lane;commit=time+PASS_SECONDS;}
 }
 // A rival may establish an inside line ahead of a bend when the
 // trailing kart is still back. Never move across an overlapping/closing
 // opponent, override a committed pass, or defend against a stopped kart.
 if(!towing&&defensiveSide&&room>=1.7&&commit<=time&&
    traffic.some(o=>o.ahead<-o.gap-2.8&&o.ahead>-9.5&&o.other.speed>5&&Math.abs(o.lane-current)<o.width*1.25)){
  const inside=defensiveSide*Math.min(room-.2,1.25);
  if(laneCost(inside)<18)lane=inside;
 }
 // The return to a preferred lane must follow the same swept path checks
 // as a pass. Hold station alongside a rival until the path opens.
 if(commit<=time&&Math.abs(lane-current)>.15){
  // A driver can already be alongside the passing line at a bend. Avoid
  // steering back behind a slower kart before the closing gap is safe.
  const mergingBehind=traffic.some(o=>o.ahead>0&&o.other.speed<=r.speed&&
    o.ahead<o.gap+4+(r.speed-o.other.speed)*.8&&
    Math.abs(o.lane-current)>=o.width&&Math.abs(o.lane-lane)<o.width);
  if(mergingBehind||laneCost(lane)>=80)lane=current;
 }
 // At a narrowing, the intended lane can be inside the passing margin
 // even when the tyres have cleared the leader. Do not steer back across
 // that kart just because the initial pass commitment has expired.
 let alongside;
 if(circuit&&r.aiPassUntil>Math.max(0,time-PASS_SECONDS)&&Math.cos(near.yaw-r.yaw)>.98){
  for(const car of traffic){
   if(!car.parallel||car.ahead>car.gap+5||car.other.speed>r.speed+2)continue;
   const side=Math.sign(current-car.lane),tyres=car.width-PASS_MARGIN;
   const gap=(near.lane-car.lane)*side;
   if(gap<tyres||gap>car.width+.3||Math.abs(current-car.lane)<tyres)continue;
   // Keep at least 30 cm of the usual 45 cm shoulder allowance and
   // stay inside the edge assist threshold. Yield to other traffic.
   const limit=Math.min(2.2,room+PASS_MARGIN,near.width*.32-.05);
   const target=clamp(car.lane+side*(car.width+PASS_MARGIN),-limit,limit);
   if(Math.abs(target-current)>.3)continue;
   if(laneCost(target,car)>=18)continue;
   lane=target;
   alongside=car;
   break;
  }
 }
 let speedLimit=Infinity,blocked=false,boostSafe=!towing;
 for(const o of traffic){
  // The smoothed steering target can be a metre ahead of the chassis
  // during turn-in, or never quite reach the edge of the lane.
  const occupiedLane=o.parallel||jumping?near.lane:current;
  if(o.ahead<=0||Math.min(Math.abs(o.lane-occupiedLane),Math.abs(o.predictedLane-occupiedLane))>=o.width)continue;
  const free=Math.max(0,o.ahead-o.gap-1.0);
  const closing=Math.max(0,r.speed-o.other.speed);
  if(free<8+closing*.8)boostSafe=false;
  // Prediction reserves nitro; only an occupied lane can command a full stop.
  // Treating a possible cut-in as a stopped obstacle deadlocks tight hairpins.
  if(Math.abs(o.lane-occupiedLane)>=o.width)continue;
  // In a tight hairpin the road tangent can already point back along the
  // entry queue. A stationary kart behind the rear bumper may then project
  // just ahead into our *intended* lane. Keep its lane reserved, but let the
  // front kart creep through the clear exit instead of deadlocking the pack.
  if(Math.abs(r.speed)<5&&Math.abs(o.other.speed)<3&&free<1.1&&Math.abs(o.lane-near.lane)>o.width){
   const alongBody=(o.other.x-r.x)*Math.sin(r.yaw)+(o.other.z-r.z)*Math.cos(r.yaw);
   if(alongBody < -o.gap-.25 && !traffic.some(front=>front.ahead>0&&front.ahead<front.gap+2&&
       Math.abs(front.lane-near.lane)<front.width)){
    speedLimit=Math.min(speedLimit,4);
    lane=clamp(near.lane,-room,room);commit=time;
    continue;
   }
  }
  if(free<closing*.5+closing*closing/48+1.5){
   speedLimit=Math.min(speedLimit,Math.max(0,o.other.speed)+Math.max(0,free-1)*.65);
   // When the tyres are clear and staying clear, match the other
   // kart's pace instead of braking to a standstill alongside it.
   if(free<1.1){
    if(o===alongside){
     const side=Math.sign(near.lane-o.lane);
     const next=near.lane-Math.sin((r.velocityYaw??r.yaw)-near.yaw)*r.speed*TRAFFIC_LOOKAHEAD;
     if(Math.abs(near.lane-o.lane)>o.width-PASS_MARGIN/2&&
        (next-o.predictedLane)*side>o.width-PASS_MARGIN)continue;
    }
    blocked=true;
   }
  }
 }
 if(jumping)lane=current;
 return {lane,aiPassLane:lane,aiPassUntil:commit,speedLimit,blocked,boostSafe,holdPassingLine:!!alongside};
}
