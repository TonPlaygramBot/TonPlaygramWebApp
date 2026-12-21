// Cosmetic authored runner gait only. No operation mutates simulation data.
export const RUNNER_SCALE=Object.freeze({femur:.47,tibia:.455,stride:3.05,stance:.34,ankle:.107});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const frac=x=>x-Math.floor(x);
const smooth=x=>x*x*(3-2*x);
const front=.52;
const back=front-RUNNER_SCALE.stride*RUNNER_SCALE.stance;

export function runnerFoot(distance,side=0,pace=1){
  const phase=frac(distance/RUNNER_SCALE.stride+side*.5);
  const planted=phase<RUNNER_SCALE.stance;
  const swing=planted?0:clamp((phase-RUNNER_SCALE.stance)/(1-RUNNER_SCALE.stance),0,1);
  const stride=planted?front-phase*RUNNER_SCALE.stride:back+(front-back)*smooth(swing);
  const weight=clamp(pace,0,1);
  return {phase,planted,z:stride*weight,y:RUNNER_SCALE.ankle+(planted?0:Math.pow(Math.sin(Math.PI*swing),1.3)*.29*weight),
    pitch:planted?0:Math.sin(2*Math.PI*swing)*.26*weight};
}

// Solve in the y/z plane. Negative pitch brings the thigh forward with
// Three's +Z-forward rigs. Knee flexion is constrained by reachable length.
export function solveRunnerKnee(hipY,targetY,targetZ){
  const {femur,tibia}=RUNNER_SCALE;
  const dy=Math.max(.001,hipY-targetY),dz=targetZ;
  const distance=clamp(Math.hypot(dy,dz),Math.abs(femur-tibia)+.001,femur+tibia-.001);
  const base=Math.atan2(-dz,dy);
  const thigh=base-Math.acos(clamp((femur*femur+distance*distance-tibia*tibia)/(2*femur*distance),-1,1));
  const knee=Math.PI-Math.acos(clamp((femur*femur+tibia*tibia-distance*distance)/(2*femur*tibia),-1,1));
  return {thigh,knee};
}

export function runnerPose(r,{running=true,landingCompression=0,edge=Infinity}={}){
  const pace=running?clamp(r.vz/8.1,0,1):0,air=!r.grounded;
  const warning=r.grounded&&running?clamp((2.0-edge)/2.0,0,1):0;
  const stride=runnerFoot(r.z,0,pace),offset=runnerFoot(r.z,1,pace);
  const hipY=.86-(air?-.035:landingCompression+.048*warning)+(!air?(.014*(1-Math.cos(stride.phase*4*Math.PI)))*pace:0);
  const phase=clamp((9.5-r.vy)/19,0,1);
  let feet=[stride,offset];
  if(air){
    // Push off, tuck on ascent, then extend to meet the next surface.
    const tuck=Math.sin(Math.PI*phase),lead=frac(r.z/RUNNER_SCALE.stride)<.5?0:1;
    feet=[0,1].map(i=>({y:.15+tuck*(i===lead?.28:.43),z:i===lead?.38-.16*phase:-.31+.39*phase,
      pitch:-.20+.38*phase,planted:false}));
  }
  const swing=Math.sin(stride.phase*2*Math.PI)*pace;
  return {hipY,lean:(air?-.09:.10+.15*warning+.66*landingCompression),turn:clamp(-r.vx*.065,-.34,.34),
    roll:clamp(-r.vx*.027,-.14,.14),
    legs:feet.map(target=>({...solveRunnerKnee(hipY,target.y,target.z),pitch:target.pitch,planted:target.planted})),
    arms:[-1,1].map(sign=>({shoulder:air?-.61+sign*.19+.32*phase:sign*swing*.83-.07-.24*warning,
      elbow:air?-.98+.18*phase:-.96-Math.max(0,sign*swing)*.28-.54*landingCompression}))};
}
