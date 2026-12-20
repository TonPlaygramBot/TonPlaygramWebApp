// The two walkers share distance, not clip duration. While the foot
// bears weight its local travel exactly cancels the street translation.
const distance=1.26;
export const escortCycle = step => (step / distance) % 1;
export function escortBoot(out,cycle,sign,stride,duck) {
  const phase=(cycle+(sign<0 ? .5 : 0))%1;
  const swing=Math.max(0,phase*2-1);
  const lift=Math.sin(Math.PI*swing)**2;
  out.z=distance*(phase-.25-swing*swing*(3-2*swing))*stride;
  out.y+=(.081+.14*duck)*lift*stride;
  return out;
}

function ease(t,a,b) {
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
}

// A single cross-body sweep. Let the elbow lead, then turn the wrist
// through the final arc at .56. The lowered grip is identical at both
// ends so a paused or recycled rig cannot replay a swing.
export function escortBaton(out,phase,calm) {
  const t=calm ? 0 : phase;
  const draw=ease(t,0,.32);
  const sweep=ease(t,.30,.56);
  const follow=ease(t,.56,.72);
  const rest=ease(t,.68,1);
  const wind=draw*(1-sweep), across=sweep*(1-rest), through=follow*(1-rest);
  out.x=.36+.082*wind-.301*across+.037*through;
  out.y=1.035+.51*wind+.454*across-.229*through;
  out.z=-.229-.062*wind-.102*across-.047*through;
  out.pitch=-.39+.41*wind+.18*across-.43*through;
  out.yaw=-.12+.484*across;
  out.roll=-.12-.32*wind+1.84*across+.24*through;
  out.turn=-.27*wind+.51*across;
  return out;
}
