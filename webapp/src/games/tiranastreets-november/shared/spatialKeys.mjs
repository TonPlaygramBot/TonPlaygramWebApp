// Within the normal city extent integer keys avoid creating and hashing
// strings for each signal sample and every vehicle/pedestrian query.
// Coordinates are already floored by callers. Keep outliers unaliased.
export const cellKey = (x, z) =>
  x >= -32768 && x < 32768 && z >= -32768 && z < 32768 ? x * 65536 + z : `${x},${z}`;

export function queryKey(minX, maxX, minZ, maxZ) {
  const dx = maxX - minX, dz = maxZ - minZ;
  // Two signed 10-bit origins and two unsigned 5-bit spans. Fits a
  // positive 30-bit tagged integer even in a 32-bit browser.
  if (minX >= -512 && minX < 512 && minZ >= -512 && minZ < 512 &&
      dx >= 0 && dx < 32 && dz >= 0 && dz < 32) {
    return ((minX + 512) << 20) | ((minZ + 512) << 10) | (dx << 5) | dz;
  }
  return `${minX}:${maxX}:${minZ}:${maxZ}`;
}
