import { MathUtils, Vector3 } from 'three';

export const LUDO_CAMERA_PRESENTATION = Object.freeze({
  diceResultHoldMs: 1500, turnMs: 520, returnMs: 760,
  broadcastMs: 700, minBroadcastMs: 460, maxBroadcastMs: 980, distanceMultiplierMs: 72,
  targetBlend: .6, sideBlend: .82, turnPlayerBlend: .58, sideAvatarBlend: 1.08
});
export type LudoCinematicPose = { position: Vector3; target: Vector3; lerp: number };
const up = new Vector3(0, 1, 0);

/** The same authored Ludo shoulder, final-projectile and impact camera for both games. */
export function resolveLudoFirearmCameraPose({ muzzle, target, singleShot = false,
  phase = 'shoulder', projectile, elapsed = 0, preFireLeadMs = 1, pickupLeadMs = 0
}: { muzzle: Vector3; target: Vector3; singleShot?: boolean;
  phase?: 'shoulder' | 'projectile' | 'impact'; projectile?: Vector3;
  elapsed?: number; preFireLeadMs?: number; pickupLeadMs?: number }): LudoCinematicPose {
  const direction = target.clone().sub(muzzle);
  if (direction.lengthSq() < 1e-7) direction.set(0, 0, -1);
  direction.normalize();
  const side = up.clone().cross(direction);
  if (side.lengthSq() < 1e-7) side.set(1, 0, 0);
  side.normalize();
  if (phase === 'projectile' && projectile) return {
    position: projectile.clone().addScaledVector(direction, -.15)
      .addScaledVector(side, singleShot ? .018 : .03).addScaledVector(up, singleShot ? .07 : .082),
    target: projectile.clone().addScaledVector(direction, .34), lerp: .72
  };
  if (phase === 'impact') return {
    position: target.clone().addScaledVector(direction, -.28).addScaledVector(side, .08).addScaledVector(up, .16),
    target: target.clone().addScaledVector(up, .018), lerp: .62
  };
  const blend = MathUtils.clamp(elapsed / Math.max(1, preFireLeadMs), 0, 1);
  return {
    position: muzzle.clone().addScaledVector(direction, -(singleShot ? .36 : .46))
      .addScaledVector(side, singleShot ? .09 : .13)
      .addScaledVector(up, MathUtils.lerp(.12, singleShot ? .16 : .18, blend)),
    target: muzzle.clone().lerp(target, MathUtils.lerp(.42, .72, blend)).addScaledVector(up, .018),
    lerp: elapsed < pickupLeadMs ? .1 : .18
  };
}

// Use the same progress as the mesh and shatter effect, even on a frame
// that skips straight from flight to impact. The firing hand may already
// be lowering the prop before the last round reaches the piece.
export const LUDO_IMPACT_PROGRESS = 0.985;

export function resolveLudoVolleyCameraPose(
  shoulder: Parameters<typeof resolveLudoFirearmCameraPose>[0],
  round: { muzzle: Vector3; target: Vector3; projectile: Vector3; progress: number } | null,
  followStart: number
): LudoCinematicPose {
  if (!round || round.progress <= followStart) return resolveLudoFirearmCameraPose(shoulder);
  const { muzzle, target, projectile, progress } = round;
  if (progress >= LUDO_IMPACT_PROGRESS) {
    return resolveLudoFirearmCameraPose({ muzzle, target, phase: 'impact' });
  }
  const flight = resolveLudoFirearmCameraPose({
    muzzle, target, projectile, singleShot: shoulder.singleShot, phase: 'projectile'
  });
  // Ease onto the final round and pull back in time to see the piece
  // break. Both ends use the authored offsets and tracking speeds.
  const entering = progress < 0.34;
  if (!entering && progress <= 0.78) return flight;
  const end = entering
    ? resolveLudoFirearmCameraPose(shoulder)
    : resolveLudoFirearmCameraPose({ muzzle, target, phase: 'impact' });
  const blend = entering
    ? 1 - MathUtils.smoothstep(progress, followStart, 0.34)
    : MathUtils.smoothstep(progress, 0.78, LUDO_IMPACT_PROGRESS);
  flight.position.lerp(end.position, blend);
  flight.target.lerp(end.target, blend);
  flight.lerp = MathUtils.lerp(flight.lerp, end.lerp, blend);
  return flight;
}

export function applyLudoCinematicPose(position: Vector3, target: Vector3, pose: LudoCinematicPose, deltaSeconds: number) {
  if (!(deltaSeconds > 0)) return;
  const rate = MathUtils.clamp(pose.lerp ?? .28, .02, 1);
  const blend = 1 - Math.pow(1 - rate, deltaSeconds * 60);
  const tracking = 1 - Math.pow(1 - Math.min(1, rate * 1.18), deltaSeconds * 60);
  if (!pose.position?.isVector3 || !pose.target?.isVector3 || rate === 1) {
    if (pose.position?.isVector3) position.lerp(pose.position, blend);
    if (pose.target?.isVector3) target.lerp(pose.target, tracking);
    return;
  }

  // A straight trip to the far shoulder passes almost directly above the
  // aim point, where lookAt can flip the board in a single frame. Ease the
  // horizontal radius and shortest turn separately, around the moving aim.
  const x = position.x - target.x, z = position.z - target.z;
  const nextX = pose.position.x - pose.target.x, nextZ = pose.position.z - pose.target.z;
  const from = Math.atan2(x, z);
  const angle = Math.atan2(nextX, nextZ) - from;
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  const maxTurn = 10 * deltaSeconds;
  const yaw = from + MathUtils.clamp(turn * blend, -maxTurn, maxTurn);
  const radius = MathUtils.lerp(Math.hypot(x, z), Math.hypot(nextX, nextZ), blend);
  target.lerp(pose.target, tracking);
  position.set(
    target.x + Math.sin(yaw) * radius,
    MathUtils.lerp(position.y, pose.position.y, blend),
    target.z + Math.cos(yaw) * radius
  );
}

export function resolveLudoBroadcastDuration(distance: number) {
  const c = LUDO_CAMERA_PRESENTATION;
  return MathUtils.clamp(c.broadcastMs + (distance - 3.2) * c.distanceMultiplierMs, c.minBroadcastMs, c.maxBroadcastMs);
}

/** Stable top/bottom view; side players use the same shoulder-wide table framing. */
export function resolveLudoDiceCameraTarget(home: Vector3, seat: Vector3, seatIndex: number,
  surfaceY: number, targetLift: number) {
  const direction = seat.clone().sub(home).setY(0);
  if (seatIndex === 0 || seatIndex === 2 || Math.abs(direction.z) >= Math.abs(direction.x)) return home.clone();
  const c = LUDO_CAMERA_PRESENTATION;
  const target = home.clone().lerp(seat, c.turnPlayerBlend * c.sideAvatarBlend);
  target.y = surfaceY + targetLift;
  return target;
}
