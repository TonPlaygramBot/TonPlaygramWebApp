// Shared by the hand rig, the game prop and the simulated contact. These are
// coordinates in the performer's frame, positive forward along local -Z.
const unit = value => Math.max(0, Math.min(1, value));
const smooth = value => {
  const x = unit(value);
  return x * x * (3 - 2 * x);
};
const mix = (a,b,t) => a + (b-a) * t;
const carry = {
  pad: [.35, 1.15, .30],
  chalk: [.33, 1.08, .31],
  ink: [.02, 1.19, .39],
  bloom: [.32, 1.24, .36]
};

export function arcadeGrip(pose) {
  const action = pose?.action;
  const kind = action?.kind ?? pose?.selected;
  const [x,y,z] = carry[kind] ?? carry.chalk;
  if (!action) return {right:x, height:y, forward:z};
  const {age, wind, active, follow, recovery} = action;
  const windup = smooth(age / Math.max(.001,wind));
  const arc = Math.sin(Math.PI * windup);
  const contact = smooth((age-wind) / Math.max(.001,active));
  const sweep = smooth((age-wind-active) / Math.max(.001,follow));
  const relax = smooth((age-wind-active-follow) / Math.max(.001,recovery));
  // The pad is a ring of light. It stretches beyond the palm at the centre
  // of the tag, then shrinks as the hand crosses back towards the body.
  if (kind === 'pad') {
    const pulse = Math.sin(Math.PI * contact);
    return {
      right: mix(x + .10*arc - .06*windup - .50*contact + .07*sweep,x,relax),
      height: mix(y + .16*windup + .07*pulse - .17*sweep,y,relax),
      forward: mix(z + .26*windup + .54*pulse - .22*sweep,z,relax)
    };
  }
  // The two-palm glow stays in the centre of a portrait view. The other
  // items sit over the right hand. The charge can pause there without drifting.
  const scoop = kind === 'chalk', glow = kind === 'ink';
  const rise = Math.sin(Math.PI * .5 * (contact + sweep));
  return {
    right: mix(mix(x,glow ? .015 : .26,windup) + arc * (glow ? -.08 : .088) - .16*rise,x,relax),
    height: mix(mix(y,glow ? 1.31 : 1.23,windup) + arc * (scoop ? -.16 : glow ? .075 : .19) + .26*rise,y,relax),
    forward: mix(mix(z,.48,windup) - arc * (glow ? .05 : .15) + .10*rise,z,relax)
  };
}

export function posing(state) {
  return !!(state && (state.selected || state.panelDown || state.action || state.fall || state.reaction || state.stun || state.reach || state.guard));
}

export function fallPose(remaining = 0) {
  const elapsed = 1.3 - remaining;
  return smooth(elapsed/.39) * smooth(remaining/.68);
}
