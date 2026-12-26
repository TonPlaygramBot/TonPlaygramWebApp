import { MAX_CUE_TIP_OFFSET_RATIO, MAX_SPIN_OFFSET, normalizeSpinInput } from './poolRoyaleSpinUtils.js';
import { resolveCueShotClearance } from './shared/cueShotClearance.js';
import { poolRoyaleStrokeIsClear } from './poolRoyaleCueStrokeClearance.js';

/** Match the angular impulse's contact coordinates. Changing cue elevation
 * rotates the leather cap, not the requested point on the white ball. */
export function poolRoyaleCuePose({ ball, aim, spin, elevation, radius, tipRadius, length, pull, axialContact = false }) {
  const mag = Math.hypot(aim?.x ?? 0, aim?.z ?? 0);
  const x = mag > 1e-8 ? aim.x / mag : 0;
  const z = mag > 1e-8 ? aim.z / mag : 1;
  const { x: sx, y: sy } = normalizeSpinInput(spin);
  const side = sx * MAX_CUE_TIP_OFFSET_RATIO / MAX_SPIN_OFFSET;
  const up = sy * MAX_CUE_TIP_OFFSET_RATIO / MAX_SPIN_OFFSET;
  const rear = Math.sqrt(Math.max(0, 1 - side ** 2 - up ** 2));
  const axis = { x: x * Math.cos(elevation), y: -Math.sin(elevation), z: z * Math.cos(elevation) };
  const normal = axialContact
    ? { x: -axis.x, y: -axis.y, z: -axis.z }
    : { x: -x * rear - z * side, y: up, z: -z * rear + x * side };
  // The returned tip is the model's leather apex. Its cap centre is one radius behind it.
  const tip = {
    x: ball.x + normal.x * (radius + tipRadius) + axis.x * tipRadius,
    y: ball.y + normal.y * (radius + tipRadius) + axis.y * tipRadius,
    z: ball.z + normal.z * (radius + tipRadius) + axis.z * tipRadius
  };
  return { tip, back: { x: tip.x - axis.x * length, y: tip.y - axis.y * length, z: tip.z - axis.z * length }, pull };
}

// Envelope for createPoolRoyalCue: spherical leather nose, the leather
// and ferrule, then the tapered wood/stripe and the spherical butt cap.
export function poolRoyaleCueEnvelope(radius, tipRadius, buttRadius, frontRatio = 0.28) {
  const scale = radius / 0.0525;
  const woodStart = 0.0375 * scale;
  return length => {
    const woodLength = length - woodStart;
    if (!(woodLength > 0)) return [{ from: 0, to: length, radius: buttRadius }];
    const frontLength = woodLength * frontRatio;
    const rearShaft = (woodLength - frontLength) * 0.55;
    const woodTip = 0.008 * scale;
    const woodButt = 0.025 * scale;
    const join = woodTip + (woodButt - woodTip) * frontRatio;
    const sections = [
      { from: tipRadius, to: 0.0225 * scale, radius: tipRadius },
      { from: 0.0225 * scale, to: woodStart, radius: Math.max(tipRadius, woodTip) }
    ];
    let start = woodStart;
    for (const [span, fromRadius, toRadius, count] of [
      [frontLength, woodTip, join, 5],
      [rearShaft, join, woodButt, 5],
      [woodLength - frontLength - rearShaft, woodButt * 1.001, woodButt * 1.001, 1]
    ]) {
      for (let i = 0; i < count; i++) {
        sections.push({ from: start + span * i / count, to: start + span * (i + 1) / count,
          radius: fromRadius + (toRadius - fromRadius) * (i + 1) / count });
      }
      start += span;
    }
    sections.push({ from: length, to: length, radius: buttRadius });
    const stripeTail = (woodLength - frontLength) * 0.03;
    sections.push({ from: length, to: length + stripeTail, radius: woodButt * 1.001 });
    return sections;
  };
}

export function solvePoolRoyaleCue(options) {
  const { ball, balls, boxes, aim, spin, clothY, radius, tipRadius, buttRadius, length, pull, baseElevation, maxElevation, railBridgeElevation, railMeshIsClear } = options;
  const posesFor = (offset, elevation) =>
    poolRoyaleCuePose({ ball, aim, spin: offset, elevation, radius, tipRadius, length, pull });
  const requested = normalizeSpinInput(spin);
  const profile = poolRoyaleCueEnvelope(radius, tipRadius, buttRadius);
  const constraints = { posesFor, balls, boxes, clothY, tipRadius, buttRadius,
    isStrokeClear: (pose, obstacles) => poolRoyaleStrokeIsClear(pose, { ...obstacles, profile }),
    baseElevation, maxElevation };
  let solved = resolveCueShotClearance({ ...constraints, spin: requested });
  let raisedContact = false;
  // A frozen ball can leave only the upper face accessible. Offer the least
  // measured lift above centre ONLY for a neutral request; do not reverse
  // requested draw/side spin, or silently change the aiming direction.
  if (solved.blocked && requested.x === 0 && requested.y === 0) {
    for (const ratio of [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]) {
      const y = MAX_SPIN_OFFSET * ratio;
      const candidate = resolveCueShotClearance({ ...constraints, spin: { x: 0, y } });
      if (!candidate.blocked) {
        solved = { ...candidate, limited: true };
        raisedContact = true;
        break;
      }
    }
  }
  // A jaw's broad cushion box can include open air. If it vetoes a
  // stroke, retry against the mounted measured table, retaining the cloth,
  // other balls, original elevation limit and the requested spin direction.
  // Non-neutral requests may only recover through this exact-mesh retry:
  // a more upright coaxial rail bridge remains available for neutral hits only.
  const neutralRequest = requested.x === 0 && requested.y === 0;
  if (solved.blocked && (neutralRequest || typeof railMeshIsClear === 'function') &&
      boxes?.length && Number.isFinite(railBridgeElevation) && railBridgeElevation > maxElevation) {
    const noRail = resolveCueShotClearance({ ...constraints, boxes: [], spin: requested });
    if (!noRail.blocked) {
      const precise = typeof railMeshIsClear === 'function' ? {
        ...constraints, boxes: [],
        isStrokeClear: (pose, obstacles) => poolRoyaleStrokeIsClear(pose, { ...obstacles, profile }) &&
          railMeshIsClear(pose, profile)
      } : constraints;
      if (precise !== constraints) {
        const preciseHit = resolveCueShotClearance({ ...precise, spin: requested });
        if (!preciseHit.blocked) return { ...preciseHit, raisedContact: false, railPrecision: true,
          pose: posesFor(preciseHit.spin, preciseHit.elevation) };
        if (!neutralRequest) return { ...solved, raisedContact, pose: posesFor(solved.spin, solved.elevation) };
      }
      const railPoses = (offset, elevation) =>
        poolRoyaleCuePose({ ball, aim, spin: offset, elevation, radius, tipRadius, length, pull,
          axialContact: true });
      const bridge = resolveCueShotClearance({ ...precise, posesFor: railPoses,
        spin: requested, baseElevation: maxElevation, maxElevation: railBridgeElevation });
      if (!bridge.blocked) {
        return {
          ...bridge, raisedContact: true, axialContact: true, railPrecision: precise !== constraints,
          contactIndicator: { x: 0, y: Math.sin(bridge.elevation) },
          pose: railPoses(bridge.spin, bridge.elevation)
        };
      }
    }
  }
  return { ...solved, raisedContact, pose: posesFor(solved.spin, solved.elevation) };
}
