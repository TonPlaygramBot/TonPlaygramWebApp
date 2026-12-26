import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute } from 'three';

// Pool's aim and follow guides are always two endpoints. In the locked
// Three.js renderer setFromPoints/computeLineDistances create new attributes;
// reusing these keeps the GPU buffers allocated for the life of the table.
export function createPoolGuideSegmentGeometry(withDistance = false) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',
    new Float32BufferAttribute(new Float32Array(6), 3).setUsage(DynamicDrawUsage));
  if (withDistance) {
    geometry.setAttribute('lineDistance',
      new Float32BufferAttribute(new Float32Array(2), 1).setUsage(DynamicDrawUsage));
  }
  return geometry;
}

// Match BufferGeometry.setFromPoints's Float32 rounding and missing-z handling.
// Line distances are calculated from the rounded positions, just as Three's
// Line.computeLineDistances does. Skip the upload when endpoints have not changed.
export function updatePoolGuideSegment(geometry, start, end) {
  const position = geometry.getAttribute('position');
  const values = position.array;
  const ax = Math.fround(start.x), ay = Math.fround(start.y), az = Math.fround(start.z || 0);
  const bx = Math.fround(end.x), by = Math.fround(end.y), bz = Math.fround(end.z || 0);
  const changed = !Object.is(values[0], ax) || !Object.is(values[1], ay) ||
    !Object.is(values[2], az) || !Object.is(values[3], bx) ||
    !Object.is(values[4], by) || !Object.is(values[5], bz);
  if (changed) {
    position.setXYZ(0, ax, ay, az);
    position.setXYZ(1, bx, by, bz);
    position.needsUpdate = true;
    const lineDistance = geometry.getAttribute('lineDistance');
    if (lineDistance) {
      const x = ax - bx, y = ay - by, z = az - bz;
      const distance = Math.fround(Math.sqrt(x * x + y * y + z * z));
      if (!Object.is(lineDistance.array[1], distance)) {
        lineDistance.setX(1, distance);
        lineDistance.needsUpdate = true;
      }
    }
  }
  if (changed || geometry.boundingSphere === null) geometry.computeBoundingSphere();
}
