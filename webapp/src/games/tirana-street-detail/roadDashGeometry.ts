import { BufferAttribute, BufferGeometry, PlaneGeometry } from 'three';

export type RoadDash = { a: readonly number[]; b: readonly number[]; bridge?: boolean };

/** Build the single street-paint draw directly. Reusing one quad keeps the
 * exact Float32 rounding of the sequential Three transforms, including on
 * diagonal roads, without constructing and merging a geometry per dash. */
export function roadDashGeometry(dashes: readonly RoadDash[], mode: 'racing' | 'city' | 'career') {
  if (!dashes.length) return;
  const racing = mode === 'racing';
  const width = racing ? .12 : .13;
  const elevation = racing ? .102 : .18;
  const repeat = racing ? 6 : 8;
  const vertices = dashes.length * 4;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const uvs = new Float32Array(vertices * 2);
  // As in BufferGeometry.setIndex, 0xffff is reserved for primitive restart.
  const indices = vertices > 65535 ? new Uint32Array(dashes.length * 6) : new Uint16Array(dashes.length * 6);
  const quad = new PlaneGeometry(width, 1);
  const { position, normal, uv } = quad.attributes;
  for (let i = 0; i < dashes.length; i++) {
    const { a, b, bridge } = dashes[i];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz) + (racing ? .1 : .2);
    for (let j = 0; j < 4; j++) {
      position.setXYZ(j, (uv.getX(j) - .5) * width, (uv.getY(j) - .5) * length, 0);
      normal.setXYZ(j, 0, 0, 1);
    }
    quad.rotateX(-Math.PI / 2);
    quad.rotateY(Math.atan2(dx, dz));
    quad.translate((a[0] + b[0]) / 2, elevation, (a[1] + b[1]) / 2);
    positions.set(position.array, i * 12);
    normals.set(normal.array, i * 12);
    for (let j = 0; j < 4; j++) {
      const offset = (i * 4 + j) * 2;
      if (mode === 'career') {
        // Metres from the centre. -1 preserves the separate bridge finish.
        uvs[offset] = bridge ? -1 : (uv.getX(j) - .5) * width;
        uvs[offset + 1] = (uv.getY(j) - .5) * length;
      } else {
        uvs[offset] = position.getX(j) / repeat;
        uvs[offset + 1] = position.getZ(j) / repeat;
      }
    }
    for (let j = 0; j < 6; j++) indices[i * 6 + j] = i * 4 + quad.index!.getX(j);
  }
  quad.dispose();
  return new BufferGeometry()
    .setIndex(new BufferAttribute(indices, 1))
    .setAttribute('position', new BufferAttribute(positions, 3))
    .setAttribute('normal', new BufferAttribute(normals, 3))
    .setAttribute('uv', new BufferAttribute(uvs, 2));
}
