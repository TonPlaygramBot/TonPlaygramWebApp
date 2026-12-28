import {circuitDistance,cornerSpeedLimit,sampleCircuitDistance} from './circuitMetrics.mjs';

const notes = new WeakMap();
const wrap = (distance,length)=>((distance%length)+length)%length;
const angle = value=>Math.atan2(Math.sin(value),Math.cos(value));

/** Compile one road book per immutable circuit. Use the turn of the tangent
 * over a distance window so a rounded intersection is one instruction, even
 * when the road samples are much denser on the bend than the straight. */
export function circuitNotes(track){
  if(notes.has(track))return notes.get(track);
  const n=track.points.length,length=track.length;
  const turns=[],span=Math.min(15,length/10);
  const at=i=>track.points[(i+n)%n];
  const distances=track.points.map((p,index)=>circuitDistance(track,{index,x:p.x,z:p.z}));
  const angles=track.points.map((p,i)=>{
    const before=at(i-1),after=at(i+1);
    return angle(Math.atan2(after.x-p.x,after.z-p.z)-Math.atan2(p.x-before.x,p.z-before.z));
  });
  for(let i=0;i<n;i++){
    const local=angles[i],here=distances[i];
    if(Math.abs(local)<.005)continue;
    // Accumulate signed heading increments. Subtracting endpoint headings
    // alone flips the direction of the 181° turnaround on Marie Kraja.
    let change=local;
    for(const sign of [-1,1])for(let step=1;step<n;step++){
      const j=(i+sign*step+n)%n;
      if(wrap(sign*(distances[j]-here),length)>span)break;
      change+=angles[j];
    }
    if(Math.abs(change)<.42||change*local<=0)continue;
    // The outer edge of a sweeping turn is often sampled unevenly. Pick
    // the strongest cue, then use the middle of equally strong candidates.
    const previous=turns.at(-1);
    if(previous&&previous.change*change>0&&here-previous.end<2*span){
      previous.end=here;
      if(Math.abs(change)>Math.abs(previous.change)+.001){
        previous.at=here;previous.change=change;previous.start=here;
      }else if(Math.abs(change-previous.change)<.001)previous.at=(previous.start+here)/2;
    }else turns.push({at:here,start:here,end:here,change});
  }
  const first=turns[0],last=turns.at(-1);
  if(turns.length>1&&first.start+length-last.end<2*span&&first.change*last.change>0){
    if(Math.abs(last.change)>Math.abs(first.change))turns.shift();else turns.pop();
  }
  const gates=Array.from({length:4},(_,gate)=>{
    const index=Math.ceil(gate*n/4)%n;
    return distances[index];
  });
  const result={turns,gates};
  notes.set(track,result);
  return result;
}

export function recoveryWait(racer,time){
  if(!Number.isFinite(racer?.recoveryAt)||racer.recoveryAt<0||!Number.isFinite(time))return 0;
  return Math.min(3,Math.max(0,racer.recoveryAt+3-time));
}

// Cup stages run for one lap. A driver crossing the same stripe at the
// start still has lap zero, even when the HUD already displays lap one.
export function isFinalLap(track,lap){
  return lap>=(track?.lapLimit??3);
}

export function routeCue(frame){
  if(!frame||frame.countdown||frame.retired||frame.combat||frame.nightShowdown==='ahead')return null;
  const racer=frame.racers?.find(r=>r.id===frame.playerId);
  if(!racer||racer.finished||racer.disconnected||racer.retired)return null;
  const {x,z,yaw,index,speed}=racer;
  if(![x,z,yaw].every(Number.isFinite))return null;
  const sprint=frame.openSprint;
  if(sprint){
    // No artificial closing segment on a point-to-point race. Preserve
    // both legitimate route choices rather than pointing at only one.
    if(sprint.guide?.kind==='off'||sprint.guide?.kind==='wrong')return sprint.guide;
    if(sprint.forkDistance!==undefined||!sprint.target)return null;
    if(sprint.targetAlternates?.length)return {kind:'fork',label:'Choose route'};
    if(sprint.guide)return sprint.guide;
    const dx=sprint.target.x-x,dz=sprint.target.z-z;
    const metres=Math.hypot(dx,dz);
    if(!Number.isFinite(metres)||sprint.current>=sprint.total)return null;
    return {kind:'gate',label:sprint.current+1===sprint.total?'Finish':`Gate ${sprint.current+1}/${sprint.total}`,
      metres,rotation:angle(yaw-Math.atan2(dx,dz))*180/Math.PI};
  }
  const {track}=frame;
  if(frame.freeRoam||!(track?.length>0)||track.points?.length<4||
    !Number.isInteger(index)||!track.points?.[index])return null;
  const rejoin=racer.rejoin;
  if(!frame.online&&rejoin?.until>frame.time){
    if(rejoin.blocked)return {kind:'rejoin',label:'Traffic · retry'};
    if(Math.abs(speed)<8){
      const label=rejoin.back?'Rejoined · '+rejoin.back+' m back':
        rejoin.lane>0?'Rejoined right':rejoin.lane<0?'Rejoined left':'Back on track';
      return {kind:'rejoin',label};
    }
  }
  const near={index,x,z},distance=circuitDistance(track,near),length=track.length;
  const sample=sampleCircuitDistance(track,distance);
  const width=track.points[index].width??track.width;
  if(Math.hypot(x-sample.x,z-sample.z)>width*.75){
    // A short lookahead follows the current branch at a hairpin. Express
    // the bearing in the same chase-camera coordinates as sprint gates.
    const rejoin=sampleCircuitDistance(track,distance+Math.min(9,width));
    const rotation=angle(yaw-Math.atan2(rejoin.x-x,rejoin.z-z))*180/Math.PI;
    return {kind:'off',label:'Off track',rotation};
  }
  // Compare the real travel direction with the route on both sides of
  // the projection. One sideways frame at an apex is not a wrong turn.
  const motion=(racer.velocityYaw??yaw)+(speed<0?Math.PI:0);
  if(Math.abs(speed)>2.5&&!racer.airborne&&!racer.drifting&&
    Math.cos(motion-sample.yaw)<-.58&&
    Math.cos(motion-sampleCircuitDistance(track,distance-5).yaw)<-.28&&
    Math.cos(motion-sampleCircuitDistance(track,distance+5).yaw)<-.28)
    return {kind:'wrong',label:'Wrong way',rotation:angle(yaw-sample.yaw)*180/Math.PI};

  const {turns,gates}=circuitNotes(track);
  let lo=0,hi=turns.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(turns[mid].at<distance-3)lo=mid+1;else hi=mid;
  }
  const bend=turns[lo]??turns[0];
  const ahead=bend?Math.max(0,bend.at-distance+(lo===turns.length?length:0)):Infinity;
  const gate=racer.nextGate??0;
  const remaining=wrap(gates[gate]-distance,length);
  const finish=gate===0&&isFinalLap(track,racer.lap);
  if(finish&&remaining<=Math.min(190,ahead+3))return {kind:'finish',label:'Finish',metres:remaining};
  if(bend&&ahead<=Math.min(180,Math.max(55,Math.abs(speed)*4.2))){
    const direction=bend.change<0?'Right':'Left';
    const tight=Math.abs(bend.change)>1.12;
    const hairpin=Math.abs(bend.change)>2.35;
    // Show the harder pedal only in the faster local format. Reserve
    // 350 ms for the thumb to move plus the run from turn-in to apex.
    // Ease back to a lift cue as soon as entry speed is under control.
    const target=hairpin?9:tight?13:20;
    const brakeDistance=(speed*speed-target*target)/(2*34)+speed*.35+6;
    const brake=frame.circuitDrive&&!racer.airborne&&speed>target+2&&ahead>1&&ahead<brakeDistance;
    return {kind:'corner',...(brake?{brake:true}:{}),label:hairpin?'Hairpin '+direction.toLowerCase():tight?'Sharp '+direction.toLowerCase():direction,metres:ahead,
      direction:direction.toLowerCase(),lift:speed>10&&ahead>3&&speed>cornerSpeedLimit(track,near,ahead+12,Infinity)+1.5};
  }
  if(!Number.isFinite(remaining))return null;
  return {kind:finish?'finish':'sector',label:gate?`Split ${gate}`:racer.lap===0?'Start':finish?'Finish':'Lap line',metres:remaining};
}
