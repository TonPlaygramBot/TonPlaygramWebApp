// This layer only samples the simulation. The close rig and the instanced
// silhouettes share a clock even when a player pauses or changes camera.
const smooth = t => {
  t = Math.min(1, Math.max(0,t));
  return t*t*(3-2*t);
};

export function ensembleYaw(a) {
  const v = a.duel, action = v?.action;
  if (!Number.isFinite(v?.facing)) return a.yaw;
  const weight = action ? smooth(action.age / Math.max(.001,action.wind*.78)) :
    a.unit === 'fnsh' ? smooth((v.guard || 0) * 5) : 0;
  if (!weight) return a.yaw;
  const turn = -v.facing - a.yaw;
  return a.yaw + Math.atan2(Math.sin(turn),Math.cos(turn))*weight;
}

// The NPC fades in from locomotion rather than starting in a carry pose.
export function joinWeight(action) {
  const start = smooth(action.age / Math.max(.001,.44*action.wind));
  const end = action.age - action.wind - action.active - action.follow;
  return start * (1-smooth(end/Math.max(.001,action.recovery)));
}

// Write to a persistent per-rig scratch frame. Panel contact has a sharp
// but small initial deflection, then a slower return through the torso.
// The .24 s countdown belongs to the accepted block, never a frame callback.
export function panelFrame(out, state, calm, lateral, signal = 0, carry = 0) {
  const guard = (state?.guard ?? 0) * (1-signal);
  const age = .24 - (state?.panelHit || 0);
  const spring = calm ? 0 : smooth(age/.038) * (1-smooth((age-.038)/.175));
  const seat = calm ? 0 : smooth(age/.084) * (1-smooth((age-.084)/.156));
  const free = Math.max(signal,carry,1-smooth(guard/.20))*(1-guard);
  out.seat = seat;
  out.x = -.35*free + .025*lateral*spring;
  out.y = .77 + .34*guard - .027*seat;
  out.z = -.366 + .066*free + .034*spring;
  out.yaw = .84*free + .10*lateral*spring;
  out.pitch = .041*(1-guard) + .102*spring - .044*seat;
  out.roll = -.056*free - .099*lateral*spring;
  return out;
}
