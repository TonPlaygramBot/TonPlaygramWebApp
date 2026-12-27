import { SNAKE_SEATING as reference } from '../shared/boardTableLayout.js';

// Physical measurements follow the host floor, even in Checkers where
// zero is part way up the pedestal. Model scale is always uniform.
export function duelTableFit(surfaceY, floorY = 0) {
  const unit = (surfaceY - floorY) / reference.tableHeight;
  const playerHeight = reference.playerHeight * unit;
  // Hip joint to floor, measured on the seated chess-human GLB with
  // shoes flat. The joint sits inside the body, above the seat pad.
  const hipsY = floorY + 0.604 * unit;
  return {
    unit,
    playerHeight,
    hipsY,
    chair(widthScale, heightScale, localFloor = 0) {
      return {
        floorY: localFloor,
        width: (reference.width * unit) / widthScale,
        depth: (reference.depth * unit) / widthScale,
        seatY: localFloor + (reference.seatY * unit) / heightScale,
        backHeight: (reference.backHeight * unit) / heightScale
      };
    },
    distance(edge, local) {
      return edge + (reference.depth / 2 + (local ? 0.045 : 0.055)) * unit;
    }
  };
}

// Keep the host's outline and actual tile grid. Give the square case
// enough fabric at its corners on hexagonal and octagonal tables too.
export function duelBoardShape(shape) {
  if (!shape?.createShapes) return shape;
  return {
    ...shape,
    createShapes(options) {
      const result = shape.createShapes(options);
      const outer = result.topShape.getPoints(32);
      const inset = (ratio) =>
        new options.ThreeNamespace.Shape(
          outer.map((p) => p.clone().multiplyScalar(ratio))
        );
      return {
        ...result,
        feltShape: inset(0.94),
        rimInnerShape: inset(0.92),
        feltRadius: options.radius * 0.94
      };
    }
  };
}
