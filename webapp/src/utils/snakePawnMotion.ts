import { MathUtils, type Curve, type Vector3 } from 'three';

// Keep one continuous foot path across pickup, travel and landing. Sampling
// by distance prevents speed jumps between unevenly spaced control points.
export function sampleSnakePawn(
  out: Vector3, from: Vector3, to: Vector3, curve: Curve<Vector3>, kind: string,
  progress: number, height: number, reducedMotion = false, physicalSafe = false
) {
  const t = MathUtils.clamp(progress, 0, 1);
  if (t === 0 || t === 1) return out.copy(t === 1 ? to : from);
  const u = MathUtils.smootherstep(t, 0, 1);
  if (reducedMotion && !physicalSafe) return out.lerpVectors(from, to, u);
  if (kind !== 'ladder' && kind !== 'snake') {
    out.lerpVectors(from, to, u);
    // A token entering from the opposite rail has to clear all three tiers.
    const distance = Math.hypot(from.x - to.x, from.z - to.z);
    const lift = Math.max(height * .55, distance * .26, Math.abs(to.y - from.y));
    out.y += 4 * t * (1 - t) * lift;
    return out;
  }
  const travel = MathUtils.smootherstep(t, .13, .87);
  curve.getPointAt(travel, out);
  // Small, smooth rises on the climb. The descent follows the snake directly.
  const stride = kind === 'ladder' && (!physicalSafe || !reducedMotion) ? Math.sin(travel * Math.PI * 6) ** 2 : 0;
  out.y += height * (.24 + stride * .115);
  if (t < .13) {
    const phase = MathUtils.smootherstep(t, 0, .13);
    out.lerp(from, 1 - phase);
    if (physicalSafe) out.y += height * .65 * Math.sin(Math.PI * phase);
  }
  if (t > .87) {
    const phase = MathUtils.smootherstep(t, .87, 1);
    out.lerp(to, phase);
    if (physicalSafe) out.y += height * .65 * Math.sin(Math.PI * phase);
  }
  return out;
}
