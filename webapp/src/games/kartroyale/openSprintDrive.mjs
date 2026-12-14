import {createRacer, stepRacer, STEP} from './legacySimulation.mjs';
import {openSprintGates, startOpenSprint, stepOpenSprint} from './openCitySprint.mjs';

const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
/** Keep the real mapped points. Do not turn the finish into a return segment. */
export function createOpenSprintSampler(course) {
  if (!course?.path?.length) throw Error('Invalid open course');
  let distance=0;
  let previous;
  const segments=course.path.map(({a,b,width,length},index)=>{
    if (![...a,...b,width,length].every(Number.isFinite)||width<6||length<=0||
        Math.abs(Math.hypot(b[0]-a[0],b[1]-a[1])-length)>1e-5||
        (previous&&(previous[0]!==a[0]||previous[1]!==a[1]))) throw Error('Invalid open segment');
    previous=b;
    const s={distance,index,length,width,a:[...a],b:[...b],yaw:Math.atan2(b[0]-a[0],b[1]-a[1])};
    distance+=length;
    return s;
  });
  function indexAt(at){
    let lo=0,hi=segments.length;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(segments[mid].distance<=at)lo=mid;else hi=mid;
    }
    return lo;
  }
  return Object.freeze({
    length:distance,
    // Lock the search to the active leg. Parallel streets beyond a missed
    // checkpoint must never pull either race progress or guidance forwards.
    project(x,z,from,to,roadOnly=false){
      let best=Infinity,metres=from;
      for(let i=indexAt(from);i<segments.length&&segments[i].distance<=to;i++){
        const {a,b,width,length,distance}=segments[i],ux=(b[0]-a[0])/length,uz=(b[1]-a[1])/length;
        const d=clamp((x-a[0])*ux+(z-a[1])*uz,Math.max(0,from-distance),Math.min(length,to-distance));
        const sideways=Math.hypot(x-a[0]-ux*d,z-a[1]-uz*d);
        if((roadOnly&&sideways>width/2+1.5)||sideways>=best)continue;
        best=sideways;metres=distance+d;
      }
      return metres;
    },
    sample(metres) {
      if(!Number.isFinite(metres))throw Error('Invalid open distance');
      const at=clamp(metres,0,distance),lo=indexAt(at);
      const {a,b,width,yaw,length,distance:start}=segments[lo],t=at===distance?1:clamp((at-start)/length,0,1);
      return {x:t===1?b[0]:a[0]+(b[0]-a[0])*t,z:t===1?b[1]:a[1]+(b[1]-a[1])*t,yaw,width,index:lo,distance:at};
    }
  });
}

/** Solo simulation adapter. The normal city collision world remains authoritative
 * for contacts; the separate open timing state is authoritative for this event. */
export function createOpenSprintDriver(course, drivingWorld, {id='local',name='Player',gateSpacing=175,terrainMode}={}) {
  if(typeof drivingWorld?.move!=='function'||typeof drivingWorld?.recover!=='function')throw Error('Open sprint requires city collisions');
  const sampler=createOpenSprintSampler(course);
  const gates=openSprintGates(course,gateSpacing);
  const start=sampler.sample(0);
  const track={
    topology:'open',terrainMode,
    // No loop-specific road props. City rendering owns scenery for this event.
    width:course.minWidth??start.width,
    length:sampler.length,
    points:[...course.path.map(e=>({x:e.a[0],z:e.a[1],width:e.width})),
      {x:course.path.at(-1).b[0],z:course.path.at(-1).b[1],width:course.path.at(-1).width}]
  };
  const racer=createRacer(track,id,name,0,false,start);
  racer.roamRecovery={x:start.x,z:start.z,yaw:start.yaw};
  let state=startOpenSprint(),time=0;
  return {
    sampler,gates,racer,
    get timing(){return {...state};},
    step(input,dt=STEP) {
      if(state.finished||racer.retired||racer.disconnected||!Number.isFinite(dt)||dt<=0)return {...state};
      const step=Math.min(dt,STEP*3);
      time+=step;
      const before={x:racer.x,z:racer.z};
      const recoveryAt=racer.recoveryAt;
      const recovering=(racer.waterRecovery||0)>0;
      stepRacer(racer,input,track,step,time,'pro',drivingWorld);
      state=stepOpenSprint(state,gates,before,racer,{
        elapsed:time,recovered:recovering||(racer.waterRecovery||0)>0||racer.recoveryAt!==recoveryAt||!!racer.retired
      });
      racer.nextGate=state.nextGate;
      racer.gates=state.nextGate;
      racer.progress=state.nextGate/gates.length;
      if(state.finished){racer.finished=true;racer.finishTime=state.finishTime;racer.speed=0;}
      return {...state};
    }
  };
}
