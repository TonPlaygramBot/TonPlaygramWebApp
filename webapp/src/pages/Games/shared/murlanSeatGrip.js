import { murlanFanShape } from './murlanHand.js';

const ease = (value, from, to) => {
  const u = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return u * u * (3 - 2 * u);
};

// Measurements in the unscaled 76 cm seating frame. Cards stay real
// scene meshes so dealing, playing and face-down privacy use one path.
export const murlanSeatGrip = Object.freeze({
  centerY: 0.455,
  crownHeight: 0.033,
  frontZ: 0.374,
  layerGap: 0.0048,
  pitch: -0.14,
  cardScale: 0.49,
  span(count) {
    return Math.min(0.350, Math.max(0, count - 1) * 0.048);
  },
  rest(span, count) {
    if (count === 0) return { x: 0.138, y: 0.327, z: 0.365, curl: 0.25 };
    // Support the outer edges. The left hand sits on the frontmost
    // layer of the fan, which can be over 8 cm ahead of the first card.
    const depth = Math.min(18, Math.max(0, (count ?? 1) - 1)) * this.layerGap;
    return {
      x: Math.max(.091, span * .41 + .062), y: .388,
      z: this.frontZ + .027, leftZ: this.frontZ + depth + .022, curl: 1.1
    };
  },
  // Use the same phase markers as the actual card flight. Open the
  // pinching fingers on approach; close at pickup and unfold after release.
  pinch(phase, contact, release) {
    const support = (start, end) => ease(phase, start, contact) * (1 - ease(phase, release + start * .4, end));
    const open = ease(phase, 0, contact * 0.44) * (1 - ease(phase, contact * 0.44, contact));
    const pinch = ease(phase, contact * 0.6, contact) * (1 - ease(phase, release, release + 0.11));
    const follow = ease(phase, release, release + 0.075) * (1 - ease(phase, release + 0.075, 0.84));
    return {
      thumb: 0.47 + 1.55 * pinch - 0.45 * open - 0.47 * follow,
      index: .47 - .26 * open - .28 * follow,
      opposition: .96 * ease(phase, .04, contact) * (1 - ease(phase, release, .66)),
      spread: .32 * open + .54 * follow,
      middle: .47 + .82 * support(.07, .69) - .23 * follow,
      ring: .47 + .54 * support(.095, .72) - .12 * follow,
      pinky: .47 + .32 * support(.12, .755),
      aperture: .455 - .185 * ease(phase, 0, .09) * (1 - ease(phase, .79, .98)),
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
