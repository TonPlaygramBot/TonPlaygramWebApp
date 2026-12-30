// Animation-only response to actual collision-limited ground displacement.
import {MOTOR} from './playerCore.mjs';

const finite = value => Number.isFinite(value) ? value : 0;
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
// Authoring used the end of each 60 Hz simulation step for foot contact.
// Normalize the integral to that reference so existing boot contacts hold.
const envelope = rate => ({rate,scale:(rate/60)/Math.expm1(rate/60)});
const acceleration = envelope(22), braking = envelope(30);
export function groundMotion(previous, {speed: reported, travelX, travelZ, free, dt}) {
  if (!free) return {speed:0,moving:false,running:false};
  const actual = clamp(Math.min(finite(reported),Math.hypot(finite(travelX),finite(travelZ))),0,MOTOR.sprint);
  const seconds = clamp(finite(dt),0,.1);
  if (!actual) return {speed:0,moving:false,running:false};
  if (!seconds && previous) return previous;
  // The mixer advances a whole frame at the supplied cadence. Integrate the
  // speed envelope over that frame so acceleration doesn't add extra stride
  // phase at lower refresh rates. Use the end speed for the next step and
  // the existing walk/run thresholds. Blocked movement still stops at once.
  const old = finite(previous?.endSpeed ?? previous?.speed);
  const {rate,scale} = actual>old ? acceleration : braking;
  const decay = rate*seconds;
  const blend = -Math.expm1(-decay);
  const endSpeed = old + (actual-old)*blend;
  const speed = decay ? actual + (old-actual)*scale*blend/decay : old;
  const moving = endSpeed > (previous?.moving ? .08 : .16);
  // A full normal walk stays on the walk clip. Allow the analog stick to
  // decelerate through the transition without toggling between clips.
  const running = moving && endSpeed > (previous?.running ? MOTOR.walk+.04 : MOTOR.walk+.28);
  return {speed,endSpeed,moving,running};
}

export function groundCadence(speed, runningClip) {
  return clamp(finite(speed)/(runningClip?MOTOR.run:MOTOR.walk),.12,2.2);
}

export function stridePhase(time,duration) {
  if(!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0)return 0;
  return ((time/duration)%1+1)%1;
}

/** Shipped Turi clip contact calibration after the 1.78 m playable normalization. Values
 * come from the midpoint-rate of both planted ToeBase tracks (see regression).
 * Respect a cadence ceiling: extra sprint speed may still need longer strides
 * in a later animation pack, rather than artificially fast footfalls here. */
const TURI_STRIDES=Object.freeze({
  Walk:{duration:31/30,contactSpeed:1.4601983,maxCadence:1.86},
  Run:{duration:19/30,contactSpeed:5.1054057,maxCadence:1.72},
});
export function turiGroundCadence(speed,name,duration) {
  const stride=Object.hasOwn(TURI_STRIDES,name)?TURI_STRIDES[name]:undefined;
  if(!stride||!Number.isFinite(duration)||Math.abs(duration-stride.duration)>.005)return undefined;
  return clamp(finite(speed)/stride.contactSpeed,.12,stride.maxCadence);
}
