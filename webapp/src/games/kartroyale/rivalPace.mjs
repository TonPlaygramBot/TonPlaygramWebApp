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
  const speeds=new Float32Array(count),offsets=new Float32Array(count);
  for(let i=0;i<count;i++){
    const width=track.points[points[i].index].width??track.width;
    const room=kartPassingRoom(width,1.56);
    let bend=0,approach=0;
    for(let j=-4;j<=6;j++)bend+=yaw[wrap(i+j,count)];
    for(let j=0;j<=33;j++)approach+=yaw[wrap(i+j,count)]*Math.sin(Math.PI*j/33);
    // Make room to turn in, then let the look-ahead steering clip the apex.
    offsets[i]=room*clamp(approach*.66+bend*.14,-.82,.82);
    speeds[i]=clamp(Math.sqrt(122/Math.max(.025,Math.abs(bend))),8.6,50);
  }
  // Propagate braking demand backwards, including across the start line.
  // Two sweeps cover the seam, without scanning the circuit at each tick.
  for(let i=count*2-1;i>=0;i--){
    const next=speeds[(i+1)%count];
    speeds[i%count]=Math.min(speeds[i%count],Math.sqrt(next*next+54*step));
  }
  return {count,step,speeds,offsets};
}

export function rivalPace(track,near,r,role){
  let plan=plans.get(track);
  if(!plan){plan=prepare(track);plans.set(track,plan);}
  const {count,step,speeds,offsets}=plan;
  const at=circuitDistance(track,near)/step;
  const i=Math.floor(at)%count;
  const limit=speeds[i]+(at-Math.floor(at))*(speeds[(i+1)%count]-speeds[i]);
  const speed=limit*(role==='late-braker'?1.02:role==='sprinter'?.98:1);
  // Look three metres down the braking profile. Ignore minor changes
  // in the sampled bend so the pedals release at the apex.
  const approaching=speeds[(i+3)%count]<limit-.5;
  return {speed,lane:offsets[i],runway:speeds[(i+18)%count],approaching};
}
