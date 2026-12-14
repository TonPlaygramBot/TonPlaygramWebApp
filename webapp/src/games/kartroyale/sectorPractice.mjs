import {createRacer, equipKart, nearestPoint, stepRacer} from './legacySimulation.mjs';
import {circuitDistance} from './circuitMetrics.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import {sampleGhost} from './ghostLap.mjs';

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const lerp=(a,b,f)=>a+(b-a)*f;

// The simulation crosses gates by segment index, not by metres. Urban
// circuits have unequal segment lengths, so quarter-distance is inaccurate.
function gate(track,n) {
  const index=Math.ceil(track.points.length*n/4)%track.points.length;
  const point=track.points[index];
  return {...point,index,metres:n===4?track.length:circuitDistance(track,{...point,index})};
}

// Keep the first arrival at a given point. A spin or a stop must not make
// the clock jump backwards or send a hint down a nearby parallel road.
function referenceLine(track,ghost,offset,duration,start,finish) {
  const line=[];
  const count=clamp(Math.ceil(duration*8),2,1600);
  let index=start.index;
  for(let i=0;i<=count;i++){
    const time=duration*i/count;
    const pose=sampleGhost(ghost,Math.min(ghost.time,offset+time));
    if(!pose) return null;
    const near=nearestPoint(track,pose.x,pose.z,index);
    const raw=circuitDistance(track,near);
    const distance=finish.index===0&&raw<start.metres/2?raw+track.length:
      start.index===0&&raw>finish.metres*2?raw-track.length:raw;
    const valid=near.distance<=near.width*.65 && Number.isFinite(distance);
    if(i===0||i===count){
      // Reject a stale or malformed recording, never spawn on another road.
      if(!valid||Math.abs(distance-(i?finish:start).metres)>Math.max(16,near.width*1.5))return null;
    }
    if(!valid)continue;
    index=near.index;
    const at=i===0?0:i===count?finish.metres-start.metres:distance-start.metres;
    if(i>0&&(at<=line.at(-1).at||at>=finish.metres-start.metres&&i!==count))continue;
    line.push({...pose,time,at});
  }
  return line.length>=2?line:null;
}

function timeAt(line,metres){
  let lo=0,hi=line.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(line[mid].at<=metres)lo=mid;
    else hi=mid;
  }
  const a=line[lo],b=line[hi];
  return lerp(a.time,b.time,clamp((metres-a.at)/(b.at-a.at),0,1));
}

export function createSectorPractice(track,entry,sector,player){
  if(!Number.isInteger(sector)||sector<1||sector>4||!player)return null;
  const ghost=entry?.ghost;
  if(!ghost||!Array.isArray(ghost.samples)||ghost.samples.length<2||
    ghost.sectors?.length!==4||!ghost.sectors.every(t=>Number.isFinite(t)&&t>0))return null;
  const start=gate(track,sector-1),finish=gate(track,sector);
  const offset=ghost.sectors.slice(0,sector-1).reduce((a,b)=>a+b,0);
  const target=ghost.sectors[sector-1],length=finish.metres-start.metres;
  if(!(length>0)||!Number.isFinite(ghost.time)||offset+target>ghost.time+.021)return null;
  const line=referenceLine(track,ghost,offset,target,start,finish);
  if(!line)return null;
  const first=line[0],second=line[1];
  const racer=createRacer(track,player.id,player.name,player.slot,false,{...first,index:start.index});
  equipKart(racer,player.kartId);
  racer.color=player.color;
  racer.lap=1;racer.nextGate=sector%4;racer.gates=sector;
  racer.groundY=surfaceHeight(track,racer.x,racer.z);
  racer.jumpY=racer.groundY;
  // The recording contains poses, not pedal states. Estimate rolling speed
  // from the first two points and give every retry the same boost charge.
  racer.speed=clamp(Math.hypot(second.x-first.x,second.z-first.z)/second.time,0,55);
  const limit=Math.max(30,target*2+5);
  let outcome=null,clean=true;
  const pose=time=>time>=0&&time<=target?sampleGhost(ghost,Math.min(ghost.time,offset+time)):null;
  function status(time){
    const distance=circuitDistance(track,racer);
    const back=sector===1&&distance>finish.metres*2;
    const at=outcome==='finished'?length:clamp(back||time===0?0:distance-start.metres,0,length);
    const reference=timeAt(line,at);
    const ahead=Math.min(18,length-at);
    const approach=ahead/(timeAt(line,at+ahead)-reference||1);
    const delta=time-reference;
    return {sector,target,elapsed:time,delta,remaining:length-at,progress:at/length,limit,
      targetSpeed:clamp(approach,0,60),lift:ahead>5&&racer.speed>approach+3,
      ghost:pose(time),outcome,clean};
  }
  function step(input,dt,time){
    if(outcome)return outcome;
    racer.input=input;
    stepRacer(racer,input,track,dt,time,'pro',null,true);
    // Crossing sector four resets lap telemetry. Keep its final clean flag.
    clean&&=racer.telemetry.lastLap?.clean??racer.telemetry.clean;
    if(racer.retired)outcome='retired';
    else if(!racer.telemetry.valid)outcome='recovery';
    else if(racer.gates>sector)outcome='finished';
    else if(time>=limit)outcome='timeout';
    return outcome;
  }
  return {racer,sector,entry,line,finish,target,step,status,pose};
}
