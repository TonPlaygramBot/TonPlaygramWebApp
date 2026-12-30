import {sparkAt} from './festivalIgnition.mjs';
// Shared by the hand rig, the game prop and the simulated contact. These are
// coordinates in the performer's frame, positive forward along local -Z.
import { chorusInterval, pulseInterval } from './nova.mjs';
const unit = value => Math.max(0, Math.min(1, value));
const smooth = value => {
  const x = unit(value);
  return x * x * (3 - 2 * x);
};
const mix = (a,b,t) => a + (b-a) * t;
const carry = {
  pad: [.35, 1.15, .30],
  staff: [.225, 1.18, .40],
  bat: [.225, 1.18, .40],
  chalk: [.145, 1.244, .47],
  flare: [.144, 1.278, .477],
  nova: [.131, 1.235, .325],
  ink: [.044, 1.322, .56],
  bloom: [.32, 1.24, .36]
};

// Envelope of the last emitted light. Use the simulation count so a paused
// frame cannot replay a burst and slow rendering cannot add extra pulses.
export function novaPulse(action) {
  if (!action?.pulses || action.kind !== 'nova') return 0;
  const interval = action.group ? chorusInterval : pulseInterval;
  const beat = (action.age - action.wind - (action.pulses-1)*interval)/interval;
  return smooth(beat/.28)*(1-smooth((beat-.28)/.72));
}

// Ink's Y glyph stays at the left palm. Its moving star occupies the very
// same frame as the paint orb, even while the charge clock is held.
export function inkGesture(pose) {
  const a = pose.action;
  const lift = a ? smooth(a.age/a.wind) : 0;
  const open = a ? smooth((a.age-a.wind)/a.active) : 0;
  const reset = a ? smooth((a.age-a.wind-a.active)/a.follow) : 0;
  const charge = lift * unit(a?.charge ?? 0) * (1-reset);
  const extend = lift*(1-reset);
  const anchor = {
    right: -.067-.015*extend,
    height: 1.235+.024*extend,
    forward: .525+.046*extend+.048*charge
  };
  const orb = arcadeGrip(pose);
  return {anchor,orb,charge,open:open*(1-reset)};
}

// One frame for the five-star light stick, its running lights and both
// wrists. Angles are relative to the character. In Three's YXZ order the
// stick extends along local -Z through the two palm centres.
function novaHold(a) {
  return a ? smooth(a.age / a.wind) * (1-smooth((a.age-a.wind-a.active)/a.follow)) : 0;
}

export function novaFrame(state, calm = false) {
  const a = state.action;
  const hold = novaHold(a);
  const pulse = calm ? 0 : novaPulse(a);
  const tilt = state.pitch ?? 0;
  const pitch = tilt + .066 + .021*hold + .019*pulse - .087*Math.min(tilt,0)**2;
  const yaw = .181 - .044*hold;
  return {pitch,yaw,pulse, right:-Math.sin(yaw)*Math.cos(pitch),
    height:Math.sin(pitch), forward:Math.cos(yaw)*Math.cos(pitch)};
}

// Both hands, the visible wood and the swept segment share the same frame.
// The pivot lies .13 m above the bottom end of the 1.16 m handle.
/** @returns {kind is 'staff'|'bat'} */
export function isClub(kind) { return kind==='staff' || kind==='bat'; }
export const staffReach=1.03;
export const batReach=.82;
export function staffFrame(pose) {
  const a=pose.action;
  const wind=a ? smooth(a.age/a.wind) : 0;
  const across=a ? smooth((a.age-a.wind)/a.active) : 0;
  const settle=a ? smooth((a.age-a.wind-a.active)/(a.follow+a.recovery)) : 0;
  const swing=(wind-2*across)*(1-settle);
  const drive=wind*(1-settle);
  const tilt=mix(.79,Math.max(-.87,Math.min(.64,pose.pitch??0))+.12*swing,drive);
  const yaw=.86*swing-.18*(1-drive);
  return {right:Math.sin(yaw)*Math.cos(tilt),height:Math.sin(tilt),forward:Math.cos(yaw)*Math.cos(tilt),
    swing,drive};
}

export function staffTip(hand,pose) {
  const length=(pose.action?.kind ?? pose.selected)==='bat' ? batReach : staffReach;
  const v=staffFrame(pose),c=Math.cos(pose.facing),s=Math.sin(pose.facing);
  return {x:hand.x+length*(s*v.forward+c*v.right),y:hand.y+length*v.height,
    z:hand.z+length*(s*v.right-c*v.forward)};
}

export function arcadeGrip(pose, calm = false) {
  const action = pose?.action;
  const kind = action?.kind ?? pose?.selected;
  const [x,y,z] = carry[kind] ?? carry.chalk;
  if (kind === 'nova') {
    const angle = pose.pitch ?? 0;
    const hold = novaHold(action);
    const pulse = calm ? 0 : novaPulse(action);
    // Keep both arms in reach on the two Turi skins at steep views.
    const tuck = angle*angle;
    return { right:x + .017*hold,
      height:y + .31*angle + (angle < 0 ? .093*tuck : 0) + .059*hold + .043*pulse,
      forward:z + .108*angle - tuck*(angle < 0 ? .039 : .145) + .036*hold + .009*pulse };
  }
  if (isClub(kind)) {
    const {swing,drive}=staffFrame(pose);
    return {right:x+.133*swing-.20*drive, height:y+.12*swing+(.08+.23*Math.max(-.87,Math.min(.64,pose.pitch??0)))*drive,
      forward:z+.154*drive-.17*Math.abs(swing)};
  }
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
  if (kind === 'ink') {
    const settle = contact*(1-sweep);
    return {
      right: mix(mix(x,.015,windup) + .075*arc + .124*settle,x,sweep),
      height: mix(mix(y,1.31,windup) - .018*arc + .035*settle,y,sweep),
      forward: mix(mix(z,.48,windup) - .082*arc - .105*settle,z,sweep)
    };
  }
  if (kind === 'chalk' || kind === 'flare') {
    const flare = kind === 'flare';
    // An asymmetric anticipation arc leads into a continuous release.
    // Hand speed peaks just before the object becomes independent.
    const lead = action.ignition==null ? 0 : sparkAt;
    const u = unit((age-lead)/Math.max(.001,wind-lead));
    const tuck = Math.sin(Math.PI*smooth(u*1.1));
    const out = u*u*u;
    const travel = contact*(1-sweep);
    return {
      right: mix(mix(x,flare ? .20 : .26,out) + .251*tuck - .147*contact - .088*sweep,x,relax),
      height: mix(mix(y,flare ? 1.31 : 1.23,out) + (flare ? .258 : -.228)*tuck
        + (flare ? -.067 : .156)*travel - .132*sweep,y,relax),
      forward: mix(mix(z,flare ? .53 : .48,out) - (flare ? .394 : .34)*tuck
        + .105*travel - .168*sweep,z,relax)
    };
  }
  const rise = Math.sin(Math.PI * .5 * (contact + sweep));
  return {
    right: mix(mix(x,.26,windup) + arc*.088 - .16*rise,x,relax),
    height: mix(mix(y,1.23,windup) + arc*.19 + .26*rise,y,relax),
    forward: mix(mix(z,.48,windup) - arc*.15 + .10*rise,z,relax)
  };
}

export function posing(state) {
  return !!(state && (state.selected || state.panelDown || state.action || state.fall || state.reaction || state.stun || state.reach || state.guard));
}

export function fallPose(remaining = 0) {
  const elapsed = 1.3 - remaining;
  return smooth(elapsed/.39) * smooth(remaining/.68);
}
