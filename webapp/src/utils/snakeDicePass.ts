import { MathUtils, type Object3D, type Vector3 } from 'three';

// This starts only once the engine has resolved the turn. The read hold,
// movement and any ladder/capture effects have completed by then.
export const SNAKE_DICE_PASS_MS = 560;

/** Send the resting die around the outside of the pyramid. The tabletop is
 * centred at the origin in board space. Preserve the visible winning face
 * throughout the pass, including across a skipped frame or resize. */
export function createSnakeDicePass(
  die: Object3D, target: Vector3, startedAt: number, reducedMotion = false
) {
  const start = die.position.clone();
  const end = target.clone();
  const fromRadius = Math.hypot(start.x, start.z);
  const toRadius = Math.hypot(end.x, end.z);
  const fromAngle = Math.atan2(start.x, start.z);
  const sweep = MathUtils.euclideanModulo(Math.atan2(end.x, end.z) - fromAngle + Math.PI, Math.PI * 2) - Math.PI;
  const size = die.userData.gripHalfExtent || .05;
  return {
    type: 'dicePass',
    update(now: number) {
      const t = MathUtils.clamp((now - startedAt) / SNAKE_DICE_PASS_MS, 0, 1);
      if (t === 1) { die.position.copy(end); return true; }
      if (reducedMotion) {
        die.position.copy(t < .5 ? start : end);
        return false;
      }
      // Lift clear of the neighbouring reserve pieces before traversing.
      const travel = MathUtils.smoothstep(t, .13, .87);
      const height = MathUtils.smoothstep(Math.min(t, 1 - t), 0, .24);
      const angle = fromAngle + travel * sweep;
      const radius = MathUtils.lerp(fromRadius, toRadius, travel);
      die.position.set(
        Math.sin(angle) * radius,
        MathUtils.lerp(start.y, end.y, travel) + height * size * (6 + Math.sin(Math.PI * travel)),
        Math.cos(angle) * radius
      );
      return false;
    }
  };
}
