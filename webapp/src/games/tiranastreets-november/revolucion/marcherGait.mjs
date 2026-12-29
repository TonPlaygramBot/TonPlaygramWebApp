import { stepLanding } from './castTiming.mjs';

// Distance belongs to the person, even out of view or between borrowed
// skeletons. One cycle is two steps. The support foot in city-civilian.glb's
// Walk travels ~.45 m from phase .10 to .35, and in Run ~.36 m in .15.
const walkLength = 1.8;
const runLength = 2.4;
const unit = x => Math.max(0,Math.min(1,x));

export function marcherGait(id,x,z) {
  return { x, z, cycle:(id*.618034+.23)%1, stride:0, run:0, turn:0, landing:0, lastStride:0, lastRun:0 };
}

export function stepMarcherGait(a,dt) {
  const g=a.gait;
  if (!g || !(dt>0)) return;
  const dx=a.x-g.x, dz=a.z-g.z;
  g.x=a.x;
  g.z=a.z;
  const distance=Math.hypot(dx,dz);
  // Rebase on street transitions and while another pose owns the legs.
  // Neither a warp nor a fall should advance the next planted foot.
  const rebase=distance>dt*7+.035 || a.hidden;
  const falling=a.state==='stumble' || a.state==='recover' || a.slipAge>=0 || a.duel?.fall;
  stepLanding(g,g.run,!rebase && falling,dt);
  if (rebase || falling) {
    g.stride=g.run=g.turn=0;
    return;
  }
  // Resolve after the lane and body solver. An obstacle can cancel a
  // requested step, while a passive separation can move an idle body.
  const speed=Math.min(distance/dt,Math.hypot(a.vx,a.vz)+.15);
  const sin=Math.sin(a.yaw), cos=Math.cos(a.yaw);
  const reverse=dx*sin+dz*cos>.55*distance;
  const stride=unit((speed-.08)/1.25);
  const run=reverse ? 0 : unit((speed-1.92)/.96);
  g.stride+=(stride-g.stride)*(1-Math.exp(-17*dt));
  g.run+=(run*run*(3-2*run)-g.run)*(1-Math.exp(-10*dt));
  // Local direction of travel lets the eyes lead a corner while the hips
  // are still turning. This remains continuous across the +/-pi boundary.
  const lead=reverse || !stride || a.passing?.remaining ? 0 : (dz*sin-dx*cos)/distance*stride;
  g.turn+=(lead-g.turn)*(1-Math.exp(-12*dt));
  if (!lead && Math.abs(g.turn)<.002) g.turn=0;
  if (!stride && g.stride<.002) g.stride=0;
  if (!run && g.run<.002) g.run=0;
  if (speed<=.08) return;
  // Shorter steps for a slow shuffle; preserve the phase at a full stop.
  const length=(walkLength+(runLength-walkLength)*g.run)*Math.max(.32,stride);
  g.cycle=(1+g.cycle+(reverse ? -1 : 1)*speed*dt/length)%1;
}
