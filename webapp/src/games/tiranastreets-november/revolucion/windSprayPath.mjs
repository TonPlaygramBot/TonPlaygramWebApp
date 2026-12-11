// A wind-blown band of colour above the pavement. In the game it always
// drifts out of the scene, independent of actors or mission state.
export function sprayPoint(t, side, black) {
  return {
    x: -side * 15 * t,
    y: (black ? 2.85 : 3.38) + .32 * t * (1 - t) - .28 * t * t,
    z: -.45 - 1.8 * t
  };
}

const unit = n => Math.max(0, Math.min(1, n));
export const driftPeriod = .95;
export function sprayFrame(time, reduced, black) {
  if (reduced) return { head: 1, tail: 0 };
  const phase = ((time - (black ? .38 : 0)) % 5 + 5) % 5;
  return {
    head: unit((phase - .1) / driftPeriod),
    tail: unit((phase - 3.3) / driftPeriod)
  };
}
