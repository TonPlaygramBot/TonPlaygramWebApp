// Visual-only stance for local Royale actors. Nothing here influences gameplay.
export const ROYALE_CROUCH_DEPTH = .30;
export const ROYALE_CROUCH_SNAP = .015;
const bounded = (value, max) => Number.isFinite(value) ? Math.min(max, Math.max(0,value)) : 0;
export function stepRoyaleGroundMotion(weight, animation, dt, reset=false) {
  const target = animation==='crouch'||animation==='cover' ? 1 : 0;
  if(reset) return target;
  const previous=bounded(weight,1), elapsed=bounded(dt,.25);
  const next=target+(previous-target)*Math.exp(-elapsed*(target ? 13 : 9));
  return Math.abs(next-target)<ROYALE_CROUCH_SNAP ? target : next;
}

// A small visual weight transfer responds to actual movement, not to a bot's
// requested speed. Angles are deliberately bounded; this never moves the capsule.
const clampSigned = (n, max) => Number.isFinite(n) ? Math.max(-max, Math.min(max, n)) : 0;
export function stepRoyaleWeightTransfer(out, vx, vz, heading, dt, reset=false) {
  const t = bounded(dt, .25);
  if (reset) { out.pitch=0; out.roll=0; return out; }
  const yaw = Number.isFinite(heading) ? heading : 0;
  const x = clampSigned(vx, 12), z = clampSigned(vz, 12);
  const forward = x*Math.sin(yaw) + z*Math.cos(yaw);
  const lateral = x*Math.cos(yaw) - z*Math.sin(yaw);
  const pitch = clampSigned(forward*.016, .086);
  const roll = clampSigned(-lateral*.023, .115);
  const blend = 1-Math.exp(-t*15);
  out.pitch += (pitch-out.pitch)*blend;
  out.roll += (roll-out.roll)*blend;
  return out;
}
