import { murlanFanShape } from './murlanHand.js';

const ease = (value, from, to) => {
  const u = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return u * u * (3 - 2 * u);
};

// Measurements in the unscaled 76 cm seating frame. Cards stay real
// scene meshes so dealing, playing and face-down privacy use one path.
export const murlanSeatGrip = Object.freeze({
  avatarScale: 1.18,
  centerY: 0.455,
  crownHeight: 0.018,
  frontZ: 0.374,
  layerGap: 0.0048,
  pitch: -0.14,
  cardScale: 0.49,
  span(count) {
    return Math.min(0.336, Math.max(0, count - 1) * 0.048);
  },
  rest(span, count) {
    if (count === 0) return { x: 0.138, y: 0.327, z: 0.365, curl: 0.25 };
    return { x: Math.max(0.048, span * 0.41), y: 0.401, z: 0.393, curl: 1.1 };
  },
  // Use the same phase markers as the actual card flight. Open the
  // pinching fingers on approach; close at pickup and unfold after release.
  pinch(phase, contact, release) {
    const reach = ease(phase, 0, contact);
    const open = ease(phase, 0, contact * 0.44) * (1 - ease(phase, contact * 0.44, contact));
    const pinch = ease(phase, contact * 0.6, contact) * (1 - ease(phase, release, release + 0.11));
    const follow = ease(phase, release, release + 0.075) * (1 - ease(phase, release + 0.075, 0.84));
    const settle = 1 - ease(phase, release + 0.11, 0.86);
    return {
      thumb: 0.47 + 1.55 * pinch - 0.45 * open - 0.47 * follow,
      index: 0.47 + 0.98 * pinch - 0.48 * open - 0.49 * follow,
      support: 0.47 + 0.34 * reach * settle - 0.3 * follow,
      wristRoll: -0.065 * pinch + 0.16 * follow
    };
  },
  slot(index, count) {
    const { offset, crown, roll } = murlanFanShape(index, count);
    return {
      x: offset * (this.span(count) / Math.max(1, count - 1)),
      y: this.centerY + this.crownHeight * crown,
      // Duels can hold 27 cards. Keep the far edge in reach, while retaining
      // enough measurable depth between backs to avoid z-fighting.
      z: this.frontZ + this.layerGap * index * Math.min(1, 18 / Math.max(1, count - 1)),
      roll,
      pitch: this.pitch,
      scale: this.cardScale
    };
  }
});
