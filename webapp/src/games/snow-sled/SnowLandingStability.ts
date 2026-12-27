import type {SnowSledFrame} from './contracts';

/** Game-only virtual-rider stability rule. A bank protects the racing ribbon;
 * only an actual airborne-to-ground contact with substantial sideways motion
 * and an active extreme turn can cause the rider to lose balance. This is not
 * a real-world injury model. Existing hard-landing/boundary rules are intact. */
export function isSnowOffBalanceLanding(
  frame:Pick<SnowSledFrame,'grounded'|'finished'|'speed'|'lateralSpeed'|'landingSpeed'>,
  wasGrounded:boolean,
  steering:number,
):boolean {
  if(wasGrounded||!frame.grounded||frame.finished) return false;
  const {speed,lateralSpeed,landingSpeed}=frame;
  if(![speed,lateralSpeed,landingSpeed,steering].every(Number.isFinite))return false;
  if(speed<=4.5||landingSpeed!<2||Math.abs(lateralSpeed)<.9||Math.abs(steering)<.8)return false;
  // Actual direction of the player's velocity relative to the safe ribbon.
  // Conservative game-balance angle, with no random instability or physics change.
  return Math.atan2(Math.abs(lateralSpeed),speed)>=Math.PI/18;
}
