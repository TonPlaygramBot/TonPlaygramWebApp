// This module has no runtime imports. Keep the heavy encounter simulation
// behind the existing Career district boundary.
/** @typedef {ReturnType<typeof import('../../revolucion/supportKart.mjs').rubberFocus>} Focus */

/** @returns {Focus} */
export function incomingRound(march,mode,calm) {
  if (calm || mode!=='solo' || !march?.joined || march.escorted) return null;
  const s=march.state;
  if (!s?.session?.config?.career || s.outcome || s.paused || s.tour?.walking) return null;
  const units=s.session.field?.supportKarts;
  if (!units) return null;
  for (const k of units) {
    if (k.kind!=='rubber' || k.disabled || k.fire || k.charred || k.phase==='idle') continue;
    const r=k.round;
    if (r.focus && (r.active || r.focus.impactUntil>s.elapsed)) return r.focus;
  }
  return null;
}

// Start tracking on release and ease into slow motion for the last .24 s.
// Only scale the accumulator input. Keep the shared fixed step intact.
export function roundClock(focus,dt) {
  if (!focus || focus.impactUntil) return dt;
  const t=Math.min(1,Math.max(0,(focus.remaining-.24)/.16));
  return dt*(.31+.48*t*t*(3-2*t));
}

// A side cut on the existing lens. Never modify look input, pitch, FOV,
// saved perspective or follow-camera history. If the city contains an
// obstacle not known to the district, keep the ordinary view.
export function frameIncomingRound(camera,focus,world) {
  if (!focus) return false;
  const {eye,point}=focus;
  if (!world.clearance(eye,.22,.14) || !world.clear(eye,point)) return false;
  camera.position.set(eye.x,eye.y,eye.z);
  camera.lookAt(point.x,point.y,point.z);
  return true;
}
