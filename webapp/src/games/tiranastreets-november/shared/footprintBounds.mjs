import {buildingGround, URBAN_DATUM_BOUNDS} from '../../tirana-east/terrainCore.mjs';

// Camera and physics use the same outer ring. Always recompute bounds from the
// current vertices, since some authored solids are reshaped before indexing.
export function footprintBounds(b) {
  const points = b.p;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    minX = Math.min(minX, point[0]);
    maxX = Math.max(maxX, point[0]);
    minZ = Math.min(minZ, point[1]);
    maxZ = Math.max(maxZ, point[1]);
  }
  return {minX, maxX, minZ, maxZ};
}

export function withFootprintBounds(b) {
  const {minX, maxX, minZ, maxZ} = footprintBounds(b);
  return {...b, minX, maxX, minZ, maxZ};
}

export function withGroundedFootprint(b) {
  const solid = withFootprintBounds(b);
  // A ring entirely on the flat urban datum needs no second pass over its
  // vertices. Seam-crossing footprints still use the highest terrain sample.
  const bounds = URBAN_DATUM_BOUNDS;
  const flat = b.p.length > 0 &&
    solid.minX >= bounds[0] && solid.minZ >= bounds[1] &&
    solid.maxX <= bounds[2] && solid.maxZ <= bounds[3];
  const base = b.baseY ?? (flat ? 0 : buildingGround(b));
  solid.minY = (b.minY ?? b.minHeight ?? 0) + base;
  solid.h = b.h + base;
  return solid;
}
