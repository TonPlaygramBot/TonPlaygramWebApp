// Measurements in the unscaled 76 cm seating frame. Cards stay real
// scene meshes so dealing, playing and face-down privacy use one path.
export const murlanSeatGrip = Object.freeze({
  avatarScale: 1.18,
  centerY: 0.473,
  frontZ: 0.374,
  layerGap: 0.0048,
  pitch: -0.14,
  cardScale: 0.49,
  span(count) {
    return Math.min(0.244, Math.max(0, count - 1) * 0.039);
  },
  rest(span, count) {
    if (count === 0) return { x: 0.138, y: 0.327, z: 0.365, curl: 0.25 };
    return { x: Math.max(0.048, span * 0.43), y: 0.401, z: 0.393, curl: 1.1 };
  },
  slot(index, count) {
    const s = count > 1 ? index / (count - 1) - 0.5 : 0;
    return {
      x: s * this.span(count),
      y: this.centerY - 0.024 * s * s,
      // Duels can hold 27 cards. Keep the far edge in reach, while retaining
      // enough measurable depth between backs to avoid z-fighting.
      z: this.frontZ + this.layerGap * index * Math.min(1, 18 / Math.max(1, count - 1)),
      roll: -s * 0.42,
      pitch: this.pitch,
      scale: this.cardScale
    };
  }
});
