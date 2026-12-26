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

// Closest capsule/box distance, only after the expanded-box broad phase.
// Split the line at slab boundaries; the active distance is quadratic in
// each interval, so test the clamped minimum as well as the endpoints.
function capsuleTouchesBox(start, delta, lo, hi, box, radius) {
  if (!crossesBox(start, delta, lo, hi, box, radius)) return false;
  const cuts = [lo, hi];
  for (const axis of AXES) {
    if (Math.abs(delta[axis]) < EPSILON) continue;
    for (const face of [box.min[axis], box.max[axis]]) {
      const t = (face - start[axis]) / delta[axis];
      if (t > lo && t < hi) cuts.push(t);
    }
  }
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i], mid = (a + b) * 0.5;
    let d2 = 0, dot = 0;
    const offsets = AXES.map(axis => {
      const sample = start[axis] + delta[axis] * mid;
      if (sample >= box.min[axis] && sample <= box.max[axis]) return null;
      const offset = start[axis] - (sample < box.min[axis] ? box.min[axis] : box.max[axis]);
      d2 += delta[axis] ** 2;
      dot += offset * delta[axis];
      return [offset, delta[axis]];
    });
    const t = d2 > EPSILON ? Math.min(b, Math.max(a, -dot / d2)) : mid;
    const minDistance2 = offsets.reduce((sum, pair) => sum + (pair ? (pair[0] + pair[1] * t) ** 2 : 0), 0);
    if (minDistance2 <= radius ** 2) return true;
  }
  return false;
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
export function poolRoyaleStrokeIsClear({tip, back, pull = 0}, options) {
  if (!isPoint(tip) || !isPoint(back)) return false;
  const dx = back.x - tip.x, dy = back.y - tip.y, dz = back.z - tip.z;
  const length = Math.hypot(dx, dy, dz);
  if (!(length > EPSILON) || !Number.isFinite(length) || !Number.isFinite(pull)) return false;
  const {balls = [], boxes = [], clothY, tipRadius, buttRadius, profile} = options;
  if (![tipRadius, buttRadius].every(r => Number.isFinite(r) && r > 0)) return false;
  const travel = Math.max(0, pull);
  const delta = {x:dx / length, y:dy / length, z:dz / length};
  // Partition by material position, then sweep each subsegment backwards.
  // A single full-width capsule would wrongly treat the ferrule as the butt.
  const sections = profile?.(length);
  if (!sections?.length) return false;
  for (const { from: lo, to, radius } of sections) {
    const hi = to + travel;
    if (Number.isFinite(clothY) &&
        tip.y + Math.min(delta.y * lo, delta.y * hi) < clothY + radius) return false;
    for (const ball of balls) if (overlapsBall(tip, delta, lo, hi, ball, radius)) return false;
    for (const box of boxes) if (capsuleTouchesBox(tip, delta, lo, hi, box, radius)) return false;
  }
  return true;
}
