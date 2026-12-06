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
