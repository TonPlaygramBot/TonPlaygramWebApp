const EPSILON = 1e-8;
const AXES = ['x', 'y', 'z'];
const isPoint = p => p && AXES.every(axis => Number.isFinite(p[axis]));

// Slab test on a box expanded by the shaft radius. Conservative at corners:
// the rendered cue never cuts through cushion noses or the wooden apron.
function crossesBox(start, delta, lo, hi, box, radius) {
  for (const axis of AXES) {
    const min = box.min[axis] - radius, max = box.max[axis] + radius;
    if (Math.abs(delta[axis]) < EPSILON) {
      if (start[axis] < min || start[axis] > max) return false;
      continue;
    }
    const t0 = (min - start[axis]) / delta[axis];
    const t1 = (max - start[axis]) / delta[axis];
    lo = Math.max(lo, Math.min(t0, t1));
    hi = Math.min(hi, Math.max(t0, t1));
    if (lo > hi) return false;
  }
  return true;
}

function overlapsBall(start, delta, lo, hi, ball, radius) {
  const x = ball.x - start.x, y = ball.y - start.y, z = ball.z - start.z;
  const along = Math.max(lo, Math.min(hi, x * delta.x + y * delta.y + z * delta.z));
  return (x - along * delta.x) ** 2 + (y - along * delta.y) ** 2 +
    (z - along * delta.z) ** 2 < (ball.radius + radius) ** 2;
}

/** Exact straight swept centreline, with small conservative tapered sections.
 * Distances and obstacles share the table-local space; positive y is up.
 * tip/back describe the cue at CONTACT. Pull retracts it along that same line.
 * The receiver must omit the struck ball, which is intentionally contacted. */
export function cueStrokeIsClear({tip, back, pull = 0}, options) {
  if (!isPoint(tip) || !isPoint(back)) return false;
  const dx = back.x - tip.x, dy = back.y - tip.y, dz = back.z - tip.z;
  const length = Math.hypot(dx, dy, dz);
  if (!(length > EPSILON) || !Number.isFinite(length) || !Number.isFinite(pull)) return false;
  const {balls = [], boxes = [], clothY, tipRadius, buttRadius} = options;
  if (![tipRadius, buttRadius].every(r => Number.isFinite(r) && r > 0)) return false;
  const travel = Math.max(0, pull);
  const delta = {x:dx / length, y:dy / length, z:dz / length};
  // Partition by material position, then sweep each subsegment backwards.
  // A single full-width capsule would wrongly treat the ferrule as the butt.
  const sections = 10;
  for (let i = 0; i < sections; i++) {
    const lo = length * i / sections;
    const hi = length * (i + 1) / sections + travel;
    const dr = buttRadius - tipRadius;
    const radius = Math.max(tipRadius + dr * i / sections, tipRadius + dr * (i + 1) / sections);
    if (Number.isFinite(clothY) &&
        tip.y + Math.min(delta.y * lo, delta.y * hi) < clothY + radius) return false;
    for (const ball of balls) if (overlapsBall(tip, delta, lo, hi, ball, radius)) return false;
    for (const box of boxes) if (crossesBox(tip, delta, lo, hi, box, radius)) return false;
  }
  return true;
}

export function resolveCueShotClearance({
  spin, posesFor, balls = [], boxes = [], clothY, tipRadius, buttRadius,
  baseElevation = 0, maxElevation = Math.PI / 9, isStrokeClear = cueStrokeIsClear
}) {
  const requested = {
    x: Number.isFinite(spin?.x) ? spin.x : 0,
    y: Number.isFinite(spin?.y) ? spin.y : 0
  };
  const min = Number.isFinite(baseElevation) ? baseElevation : 0;
  const max = Math.max(min, Number.isFinite(maxElevation) ? maxElevation : min);
  const obstacles = {
    balls: balls.filter(b => isPoint(b) && Number.isFinite(b.radius) && b.radius >= 0),
    boxes: boxes.filter(b => isPoint(b?.min) && isPoint(b?.max) && AXES.every(k => b.min[k] <= b.max[k])),
    clothY, tipRadius, buttRadius
  };
  const clear = (offset, elevation) => {
    const sample = posesFor(offset, elevation);
    const poses = Array.isArray(sample) ? sample : [sample];
    return poses.length > 0 && poses.every(pose => pose && isStrokeClear(pose, obstacles));
  };
  const findElevation = offset => {
    if (clear(offset, min)) return min;
    if (max === min) return null;
    // Clearance can briefly open and close as tip height/roll change: don't
    // assume the maximum angle describes every lower candidate.
    const steps = 8;
    let previous = min;
    for (let step = 1; step <= steps; step++) {
      const angle = min + (max - min) * step / steps;
      if (clear(offset, angle)) {
        let lower = previous, upper = angle;
        for (let i = 0; i < 5; i++) {
          const mid = (lower + upper) / 2;
          if (clear(offset, mid)) upper = mid;
          else lower = mid;
        }
        return upper;
      }
      previous = angle;
    }
    return null;
  };
  const full = findElevation(requested);
  if (full !== null) return {spin:requested,elevation:full,blocked:false,limited:false};
  // Reduce only magnitude: never silently swap draw/follow or reverse sides.
  if (requested.x || requested.y) {
    for (const scale of [0.75, 0.5, 0.25, 0]) {
      const offset = {x:requested.x * scale, y:requested.y * scale};
      const elevation = findElevation(offset);
      if (elevation !== null) return {spin:offset,elevation,blocked:false,limited:true};
    }
  }
  return {spin:{x:0,y:0},elevation:max,blocked:true,limited:!!(requested.x || requested.y)};
}
