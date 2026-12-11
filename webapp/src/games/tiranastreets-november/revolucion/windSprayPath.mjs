// Fixed artwork in cab space. The bands travel forward along the outer
// edges of the street. No actor coordinates enter this animation.
export function sprayPoint(t, side, black) {
  return {
    x: -side * 6.15 * t,
    y: (black ? 3.46 : 3.585) + .32 * t * (1 - t) - .28 * t * t,
    z: -2.49 - 15 * t
  };
}

export const driftPeriod = .95;
export function sprayHead(age, reduced) {
  return age < 0 ? 0 : reduced ? 1 : Math.min(1, age / driftPeriod);
}
