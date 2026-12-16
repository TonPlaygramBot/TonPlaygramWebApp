import {circuitDistance, sampleCircuitDistance} from './circuitMetrics.mjs';
import {kartPassingRoom} from './racingDimensions.mjs';

const plans = new WeakMap();
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const wrap=(n,count)=>(n%count+count)%count;
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

// A metre-based route profile avoids treating each short source segment in
// a rounded intersection as an independent corner. Keep signed yaw so turns
// beyond 180 degrees do not accidentally switch sides.
function prepare(track) {
  const count=Math.max(50,Math.round(track.length)),step=track.length/count;
  const points=Array.from({length:count},(_,i)=>sampleCircuitDistance(track,i*step));
  const yaw=points.map((p,i)=>angle(p.yaw,points[wrap(i-1,count)].yaw));
  // A tight junction needs a wider approach. Don't aim across two adjacent
  // turns in a hairpin or chicane, even if their signed headings cancel.
  const sharp=yaw.map((change,i)=>{
    if(Math.abs(change)<.01)return 0;
    let apex=0,total=0;
    for(let j=-24;j<=13;j++){
      const turn=yaw[wrap(i+j,count)];
      if(Math.abs(j)<=4)apex+=turn;
      total+=Math.abs(turn);
    }
    return Math.abs(apex)>1.65&&total<2.5?change:0;
  });
  const speeds=new Float32Array(count),offsets=new Float32Array(count);
  const wide=new Float32Array(count),entries=new Uint8Array(count);
  for(let i=0;i<count;i++){
    const width=track.points[points[i].index].width??track.width;
    const room=kartPassingRoom(width,1.56);
    let bend=0,approach=0,setup=0,entry=0;
    for(let j=-4;j<=6;j++)bend+=yaw[wrap(i+j,count)];
    for(let j=0;j<=33;j++){
      const ahead=wrap(i+j,count),weight=Math.sin(Math.PI*j/33);
      approach+=yaw[ahead]*weight;
      // Start moving out while still at cruising speed. The steering rack
      // and tyres need time to settle before the tightest part of the bend.
      setup+=sharp[wrap(ahead+24,count)]*weight;
      if(j<=18)entry+=sharp[ahead];
    }
    entries[i]=Math.abs(entry)>1.4;
    // Make room to turn in, then let the look-ahead steering clip the apex.
    offsets[i]=room*clamp(approach*.66+bend*.14,-.82,.82);
    wide[i]=room*clamp((approach+setup)*.66+bend*.14,-.82,.82);
    speeds[i]=clamp(Math.sqrt(122/Math.max(.025,Math.abs(bend))),8.6,50);
  }
  // Propagate braking demand backwards, including across the start line.
  // Two sweeps cover the seam, without scanning the circuit at each tick.
  for(let i=count*2-1;i>=0;i--){
    const next=speeds[(i+1)%count];
    speeds[i%count]=Math.min(speeds[i%count],Math.sqrt(next*next+54*step));
  }
  return {count,step,speeds,offsets,wide,entries};
}

export function rivalPace(track,near,r,role,racers=[]){
  let plan=plans.get(track);
  if(!plan){plan=prepare(track);plans.set(track,plan);}
  const {count,step,speeds,offsets}=plan;
  const at=circuitDistance(track,near)/step;
  const i=Math.floor(at)%count;
  const limit=speeds[i]+(at-Math.floor(at))*(speeds[(i+1)%count]-speeds[i]);
  const speed=limit*(role==='late-braker'?1.02:role==='sprinter'?.98:1);
  // A wide line needs space to cross the road and turn back in. Leave the
  // shorter line to the traffic planner when another driver is close by.
  const clear=(plan.entries[i]||plan.wide[i]!==offsets[i])&&!racers.some(o=>
    o!==r&&!o.finished&&!o.disconnected&&!o.retired&&Math.abs(o.speed)>=3&&
    (o.x-r.x)**2+(o.z-r.z)**2<16**2);
  return {speed,lane:clear?plan.wide[i]:offsets[i],runway:speeds[(i+18)%count],sharpEntry:clear&&!!plan.entries[i]};
}
