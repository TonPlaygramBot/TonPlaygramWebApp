import {circuitDistance,cornerSpeedLimit,sampleCircuitDistance} from './circuitMetrics.mjs';
import {circuitNotes,isFinalLap} from './raceNavigation.mjs';
import {kartPassingRoom} from './racingDimensions.mjs';
import {roadBumps} from './roadFeel.mjs';
import {jumpRamps} from './jumpRamps.mjs';
import {boostPads} from './arcadeRules.mjs';

// The immutable route, including its closing segment, owns the stations.
// Keep the path fixed in the world as the kart accelerates or reverses.
const plans=new WeakMap();
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const wrap=(n,m)=>(n%m+m)%m;
const diff=(a,b,length)=>wrap(a-b+length/2,length)-length/2;
const bell=(distance,span)=>distance>=span?0:.5+.5*Math.cos(Math.PI*distance/span);
const spacing=4.25;
export const MAX_LINE_MARKERS=24;

export function drivingLinePlan(track){
 if(plans.has(track))return plans.get(track);
 const {length,points}=track,{turns}=circuitNotes(track);
 const count=Math.max(4,Math.round(length/spacing)),step=length/count;
 const bumps=roadBumps(track);
 const blocked=[...bumps,...jumpRamps(track),...boostPads(track)];
 const stations=[];
 for(let i=0;i<count;i++){
  const at=i*step,p=sampleCircuitDistance(track,at);
  const a=points[p.index],b=points[(p.index+1)%points.length];
  const clearance=kartPassingRoom(Math.min(a.width??track.width,b.width??track.width),1.56);
  let offset=0,bend=false;
  for(const turn of turns){
   const delta=diff(turn.at,at,length),distance=Math.abs(delta);
   if(delta>=-13&&delta<=54)bend=true;
   if(distance>=42)continue;
   // The inside of a positive-yaw bend is a negative signed lane.
   // Approach wide, meet the inside and unwind. Fade the offset on narrow roads.
   const weight=clamp(turn.change/1.32,-1,1);
   offset+=weight*(.66*bell(Math.abs(distance-23),19)-.78*bell(distance,16));
  }
  const lateral=clamp(offset,-.84,.84)*clearance;
  const x=p.x-Math.cos(p.yaw)*lateral,z=p.z+Math.sin(p.yaw)*lateral;
  let limit=cornerSpeedLimit(track,p,80,Infinity);
  let finishLimit=length-at<=80?cornerSpeedLimit(track,p,length-at-.01,Infinity):limit;
  for(const bump of bumps){
   const d=wrap(bump.distance-at,length);
   if(d>45)continue;
   const humpLimit=Math.sqrt(24**2+36*Math.max(0,d-6));
   limit=Math.min(limit,humpLimit);
   if(bump.distance>=at)finishLimit=Math.min(finishLimit,humpLimit);
  }
  // Preserve the shapes and colours of the starting checks, humps, jump
  // ramps and boost strips. A jump is still governed by the existing deck.
  const masked=Math.min(at,length-at)<2.6||blocked.some(q=>{
   const dx=x-q.x,dz=z-q.z,c=Math.cos(q.yaw),s=Math.sin(q.yaw);
   return Math.abs(dx*c-dz*s)<q.width/2+1.15&&Math.abs(dx*s+dz*c)<q.length/2+1.15;
  });
  stations.push({at,x,z,lateral,limit,finishLimit,bend,masked,yaw:p.yaw});
 }
 for(let i=0;i<count;i++){
  const a=stations[wrap(i-1,count)],b=stations[(i+1)%count];
  stations[i].yaw=Math.atan2(b.x-a.x,b.z-a.z);
 }
 const plan={stations,step};
 plans.set(track,plan);
 return plan;
}

export function markerAction(speed,limit){
 if(speed<8||!Number.isFinite(limit))return 'follow';
 if(speed>limit+4.5)return 'brake';
 if(speed>limit+1.5)return 'lift';
 return 'follow';
}

// Called by the render layer. No mutations to physics, controls or lap state.
export function visitDrivingLine(track,racer,mode,visit){
 if(mode==='off'||!racer||racer.finished||racer.retired||racer.disconnected||
  racer.waterRecovery||racer.speed<-.1||racer.reversing||racer.rollTime>0||
  ![racer.x,racer.z,racer.speed,racer.yaw].every(Number.isFinite)||
  !Number.isInteger(racer.index)||!track.points[racer.index])return;
 const distance=circuitDistance(track,racer);
 const here=sampleCircuitDistance(track,distance);
 if(Math.hypot(here.x-racer.x,here.z-racer.z)>(track.points[racer.index].width??track.width)*.75||
  Math.cos((racer.velocityYaw??racer.yaw)-here.yaw)<-.25)return;
 const {stations,step}=drivingLinePlan(track);
 const {speed}=racer;
 const first=Math.floor(distance/step)+1;
 const finish=racer.nextGate===0&&isFinalLap(track,racer.lap);
 const range=Math.min(finish?track.length-distance:track.length-2,clamp(33+speed*1.55,33,92));
 let cue;
 for(let i=0;i<Math.min(stations.length,MAX_LINE_MARKERS);i++){
  const at=(first+i)*step,ahead=at-distance;
  if(ahead>range)break;
  const station=stations[(first+i)%stations.length];
  if(ahead<2||station.masked)continue;
  const action=markerAction(speed,finish?station.finishLimit:station.limit);
  if(mode==='corners'&&!station.bend&&action==='follow')continue;
  visit(station,ahead,action,range);
  if(cue===undefined&&ahead<=10)cue=action;
 }
 return cue;
}
