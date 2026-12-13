// Pure animation envelopes. Both the LOD and close rig sample the same
// simulation time. No camera or animation callback can extend a contact.
function ease(t) {
  t = Math.min(1, Math.max(0,t));
  return t*t*(3-2*t);
}

// A short collective weight shift towards each actor's own moving slot.
// Withdrawing, helping or taking a turn always has priority.
export function lineWeight(a, time) {
  const v = a.duel, start = v?.brain?.stepAt;
  if (start == null || time <= start || time >= start + 1.55 || a.dispersing || a.paired ||
      a.held || a.injury || a.state === 'stumble' || a.state === 'recover' || v.action ||
      v.withdraw || v.rejoin || v.reach || v.stun || v.fall || v.painted || v.panelHit ||
      v.brain.moving || v.brain.ward?.active || a.stamina < 25 || a.balance < 25) return 0;
  const t = time-start;
  return ease(t/.38)*ease((1.55-t)/.64);
}

// A stop in the vest is short and high in the shoulders. A full contact
// transfers weight through the torso, then settles back over the feet.
// The separate panel spring and get-up animation own their whole interval.
export function bodyFrame(out, state, calm) {
  out.lift = out.settle = out.catch = 0;
  if (!state.reaction || !state.contactSpan || state.panelHit || state.fall) return out;
  const t = 1-state.reaction/state.contactSpan;
  const vest = state.softContact;
  const weight = (vest ? .65 : 1) * (calm ? .46 : 1);
  out.lift = weight*ease(t/.15)*ease(((vest ? .53 : .72)-t)/.39);
  if (!calm) {
    out.catch = weight*ease(t/.34)*ease((1-t)/.53);
    out.settle = weight*ease((t-.44)/.23)*ease((1-t)/.33);
  }
  return out;
}

// A shoulder wince leads the hips. The mouth closes and the gaze returns
// before the last weight shift. These channels only describe confirmed
// body reactions. No facial shapes or copies of a player's skin are needed.
export function expressionFrame(out, body, state, calm) {
  const vest = state.softContact;
  const lift = body.lift, catchWeight = body.catch;
  out.shrug = lift*(vest ? 1.35 : .74);
  out.fold = catchWeight*(vest ? .31 : .94);
  out.jaw = calm ? 0 : Math.max(.75*lift, .88*out.fold);
  out.hand = Math.max(out.shrug, out.fold);
  return out;
}
