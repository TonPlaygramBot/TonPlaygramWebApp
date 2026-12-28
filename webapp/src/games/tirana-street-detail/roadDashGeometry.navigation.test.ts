// @vitest-environment node
import { expect, it } from 'vitest';
import { PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roadDashGeometry, type RoadDash } from './roadDashGeometry';

const dashes: RoadDash[] = [
  { a: [-107.07, 442.301], b: [-106.579, 444.878] },
  { a: [1, 1], b: [1, -2], bridge: true },
  { a: [0, 0], b: [2.5, 0] },
  { a: [12010.123, -2204.5], b: [12008.912, -2203.78] }
];

it.each(['racing', 'career', 'city'] as const)('retains the original %s triangles, normals and paint UVs', mode => {
  const racing = mode === 'racing';
  const width = racing ? .12 : .13;
  // Reference the two original per-strip paths, including bridge UVs.
  const parts = dashes.map(({a, b, bridge}) => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz) + (racing ? .1 : .2);
    const quad = new PlaneGeometry(width, length);
    quad.rotateX(-Math.PI / 2).rotateY(Math.atan2(dx, dz));
    quad.translate((a[0] + b[0]) / 2, racing ? .102 : .18, (a[1] + b[1]) / 2);
    const { uv, position } = quad.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (mode === 'career') {
        uv.setXY(i, bridge ? -1 : (uv.getX(i) - .5) * width, (uv.getY(i) - .5) * length);
      } else {
        const repeat = racing ? 6 : 8;
        uv.setXY(i, position.getX(i) / repeat, position.getZ(i) / repeat);
      }
    }
    return quad;
  });
  const reference = mergeGeometries(parts, false)!;
  const result = roadDashGeometry(dashes, mode)!;
  try {
    expect(result.index!.array).toStrictEqual(reference.index!.array);
    expect(result.groups).toEqual([]);
    for (const key of ['position', 'uv', 'normal']) {
      expect(result.attributes[key].array).toStrictEqual(reference.attributes[key].array);
    }
    result.computeBoundingSphere();
    reference.computeBoundingSphere();
    expect(result.boundingSphere).toEqual(reference.boundingSphere);
  } finally {
    reference.dispose();
    result.dispose();
    parts.forEach(p => p.dispose());
  }
});

it('skips empty batches and avoids the 16-bit primitive restart index', () => {
  expect(roadDashGeometry([], 'city')).toBeUndefined();
  const full = roadDashGeometry(Array(16384).fill(dashes[0]), 'career')!;
  expect(full.index!.array).toBeInstanceOf(Uint32Array);
  expect(full.index!.getX(full.index!.count - 2)).toBe(65535);
  full.dispose();
});
