// Snake & Ladder dimensions, in metres. The host places its own origin at
// either the floor or the felt, so seatY is measured from the floor.
export const SNAKE_SEATING = Object.freeze({
  width: 0.56,
  depth: 0.54,
  seatY: 0.46,
  backHeight: 0.48,
  playerHeight: 1.78,
  tableHeight: 0.76
});

// Preserve the host's octagonal rail, including its unequal side lengths.
// The original card-table cloth is too narrow at diagonal board corners.
export function boardOctagon(shapes, feltScale) {
  const octagon = shapes.find((shape) => shape.id === 'classicOctagon');
  return {
    ...octagon,
    createShapes(options) {
      const { topShape } = octagon.createShapes(options);
      const outline = (scale) =>
        new options.ThreeNamespace.Shape(topShape.getPoints().map((point) => point.multiplyScalar(scale)));
      return {
        topShape,
        feltShape: outline(feltScale),
        rimInnerShape: outline(feltScale - 0.02),
        feltRadius: options.radius * feltScale
      };
    }
  };
}

export function boardSeatDistance(table, direction, local) {
  // Snake's 55 mm rail clearance, with the local player 10 mm closer.
  return table.getOuterRadius(direction) + SNAKE_SEATING.depth / 2 + (local ? 0.045 : 0.055);
}
