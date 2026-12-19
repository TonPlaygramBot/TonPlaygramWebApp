import { Box3, Group } from 'three';
import { fitSeatModel } from './tablePlayers.js';
import { fanMetrics, murlanFanShape } from './murlanHand.js';

const ease = (value, from, to) => {
  const u = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return u * u * (3 - 2 * u);
};

// Measurements in the unscaled 76 cm seating frame. Cards stay real
// scene meshes so dealing, playing and face-down privacy use one path.
export const murlanSeatGrip = Object.freeze({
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

export const MURLAN_LUDO_CAST = Object.freeze({ local: 2.68, opponent: 2.82 });
// Slightly advance the planted ankles so the longer thighs don't rise into
// the apron. Values in the same normalized seat frame as the hand targets.
export const MURLAN_LUDO_ANKLES = Object.freeze({ local: 0.17, opponent: 0.21 });
const ludoReferenceStature = 1.78;
// Ludo builds those dimensions in one normalized stature unit. Murlan
// preserves its own table height, rig anchor and approach to the rail.
export const MURLAN_LUDO_CHAIR = Object.freeze({
  width: 0.62 * MURLAN_LUDO_CAST.opponent / ludoReferenceStature,
  depth: 0.58 * MURLAN_LUDO_CAST.opponent / ludoReferenceStature,
  back: 0.55 * MURLAN_LUDO_CAST.opponent / ludoReferenceStature,
  seat: 0.46
});

export function createMurlanOpponentFan(cardWidth) {
  const cardScale = 0.54;
  const width = cardWidth * cardScale;
  return {
    ...murlanSeatGrip,
    cardScale,
    span(count) {
      const reference = fanMetrics(390, 844, count);
      // The same card-width-normalized overlap as the bottom hand, bounded
      // only by the seated arm span on very dense hands (up to 27 cards).
      return Math.min(.414, Math.max(0, count - 1) * width * reference.spacing / reference.cardWidth);
    },
    rest(span, count) {
      const pose = murlanSeatGrip.rest(span, count);
      return count ? { ...pose, y: 0.394 } : pose;
    },
    slot(index, count) {
      const { offset, crown, roll } = murlanFanShape(index, count);
      const slot = murlanSeatGrip.slot(index, count);
      return {
        ...slot,
        x: offset * (this.span(count) / Math.max(1, count - 1)),
        y: this.centerY + width * crown * (9 / fanMetrics(390, 844, 1).cardWidth),
        roll,
        scale: cardScale
      };
    }
  };
}

export function fitMurlanChairPresentation(model, tableHeight, wrapperScale) {
  if (model.userData.arenaChair) return model;
  fitSeatModel(model, tableHeight, wrapperScale);
  const bounds = new Box3().setFromObject(model);
  const depthRatio = MURLAN_LUDO_CHAIR.depth / 0.65;
  const scaled = new Group();
  // Apply after authored model yaw, around the fitted front-edge anchor.
  // Keep authored materials, pad height, and floor unchanged.
  scaled.scale.set(MURLAN_LUDO_CHAIR.width / 0.74, 1, depthRatio);
  scaled.position.z = bounds.max.z * (1 - depthRatio);
  scaled.add(model);
  return scaled;
}
