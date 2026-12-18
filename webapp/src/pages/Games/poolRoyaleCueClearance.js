import { MAX_CUE_TIP_OFFSET_RATIO, MAX_SPIN_OFFSET, normalizeSpinInput } from './poolRoyaleSpinUtils.js';
import { resolveCueShotClearance } from './shared/cueShotClearance.js';

/** Match the angular impulse's contact coordinates. Changing cue elevation
 * rotates the leather cap, not the requested point on the white ball. */
export function poolRoyaleCuePose({ ball, aim, spin, elevation, radius, tipRadius, length, pull }) {
  const mag = Math.hypot(aim?.x ?? 0, aim?.z ?? 0);
  const x = mag > 1e-8 ? aim.x / mag : 0;
  const z = mag > 1e-8 ? aim.z / mag : 1;
  const { x: sx, y: sy } = normalizeSpinInput(spin);
  const side = sx * MAX_CUE_TIP_OFFSET_RATIO / MAX_SPIN_OFFSET;
  const up = sy * MAX_CUE_TIP_OFFSET_RATIO / MAX_SPIN_OFFSET;
  const rear = Math.sqrt(Math.max(0, 1 - side ** 2 - up ** 2));
  const axis = { x: x * Math.cos(elevation), y: -Math.sin(elevation), z: z * Math.cos(elevation) };
  const normal = { x: -x * rear - z * side, y: up, z: -z * rear + x * side };
  // The returned tip is the model's leather apex. Its cap centre is one radius behind it.
  const tip = {
    x: ball.x + normal.x * (radius + tipRadius) + axis.x * tipRadius,
    y: ball.y + normal.y * (radius + tipRadius) + axis.y * tipRadius,
    z: ball.z + normal.z * (radius + tipRadius) + axis.z * tipRadius
  };
  return { tip, back: { x: tip.x - axis.x * length, y: tip.y - axis.y * length, z: tip.z - axis.z * length }, pull };
}

export function solvePoolRoyaleCue(options) {
  const { ball, balls, boxes, aim, spin, clothY, radius, tipRadius, buttRadius, length, pull, baseElevation, maxElevation } = options;
  const posesFor = (offset, elevation) =>
    poolRoyaleCuePose({ ball, aim, spin: offset, elevation, radius, tipRadius, length, pull });
  const solved = resolveCueShotClearance({
    spin: normalizeSpinInput(spin), posesFor, balls, boxes, clothY, tipRadius, buttRadius,
    baseElevation, maxElevation
  });
  return { ...solved, pose: posesFor(solved.spin, solved.elevation) };
}
