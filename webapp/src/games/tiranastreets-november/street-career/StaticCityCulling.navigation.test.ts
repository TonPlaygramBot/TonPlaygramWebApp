// @vitest-environment node
import { deepStrictEqual } from 'node:assert/strict';
import * as T from 'three';
import { expect, it } from 'vitest';
import { cityAltitude } from '../../tirana-east/cityTerrain.mjs';
import { StaticCityView } from './StaticCityView';

const triangles = { channel: 96, glass: 24, paint: 8, shell: 12 };
type Role = keyof typeof triangles;

// Include coherent runs, a run split between distant districts and a final
// partial page. Shared corners exercise both triangles of an indexed quad.
function street(role: Role) {
  let seed = 0x7186;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const positions: number[] = [],
    ids: number[] = [];
  for (let page = 0; page < 37; page++) {
    const far = page < 32 ? page % 16 >= 8 : page % 2 !== 0;
    const angle = random() * Math.PI * 2,
      radius = 8 + random() * 420;
    const x = page === 36 ? 0 : (far ? 3900 : 0) + Math.sin(angle) * radius;
    const z = page === 36 ? -50 : (far ? -600 : 0) + Math.cos(angle) * radius;
    for (let k = 0; k < (page === 36 ? 3 : triangles[role] / 2); k++) {
      const a = positions.length / 3,
        left = x + k * 0.65,
        right = left + random() * 1.8;
      const h = 1 + random() * 7;
      positions.push(left, 0, z, left, h, z, right, 0, z, right, h, z);
      ids.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  ids.length -= 3;
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  const Attribute =
    role === 'paint' || role === 'channel' ? T.Uint32BufferAttribute : T.Uint16BufferAttribute;
  g.setIndex(new Attribute(ids, 1));
  const mesh = new T.Mesh(g);
  mesh.castShadow = role === 'shell';
  return mesh;
}

// Reference scans every page independently, with no grouping, cached flags
// or reused terrain samples. Keep a private copy of all source indices.
function reference(g: T.BufferGeometry, stride: number) {
  const points = g.getAttribute('position'),
    source = g.index!.array.slice();
  const pages = [];
  for (let start = 0; start < source.length; start += stride) {
    const indices = source.subarray(start, start + stride);
    const box = new T.Box3();
    for (const i of indices) {
      const point = new T.Vector3().fromBufferAttribute(points, i);
      point.y += cityAltitude(point.x, point.z);
      box.expandByPoint(point);
    }
    pages.push({ indices, box: box.expandByScalar(1) });
  }
  return (camera: T.PerspectiveCamera, full: boolean) => {
    if (full) return source;
    camera.updateMatrixWorld();
    const projection = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const frustum = new T.Frustum().setFromProjectionMatrix(projection);
    const offset = new T.Vector3(0, -cityAltitude(camera.position.x, camera.position.z), 0);
    const result = source.slice();
    let n = 0;
    for (const { indices, box } of pages) {
      if (!frustum.intersectsBox(box.clone().translate(offset))) continue;
      result.set(indices, n);
      n += indices.length;
    }
    return result.subarray(0, n);
  };
}

it.each(Object.keys(triangles) as Role[])(
  'matches an exhaustive frustum scan of %s on every draw',
  (role) => {
    const view = new StaticCityView(),
      mesh = street(role),
      g = mesh.geometry;
    const camera = new T.PerspectiveCamera(74, 360 / 800, 0.1, 500);
    const original = g.index!.array,
      expected = reference(g, triangles[role] * 3);
    const uploaded = original.slice();
    let version = -1;
    view.add(mesh, role);
    for (let frame = 0; frame < 72; frame++) {
      // Revisit the identical lens and pose both before and after changing shadows.
      const step = Math.floor(frame / 4);
      const distant = step % 2 === 1;
      camera.position.set((distant ? 3900 : 0) + step, 1.62 + step * 0.45, distant ? -600 : 0);
      camera.rotation.set(-step * 0.012, step * 0.73, 0, 'YXZ');
      camera.aspect = step % 3 ? 390 / 844 : 360 / 800;
      camera.far = step === 17 ? 2 : step % 4 ? 160 : 500;
      camera.updateProjectionMatrix();
      const shadows = frame % 4 === 2;
      const indices = expected(camera, mesh.castShadow && shadows);
      const label = role + ' draw ' + frame;
      view.select(camera, shadows);
      try {
        expect(mesh.visible, label).toBe(indices.length > 0);
        if (mesh.visible) {
          const { start, count } = g.drawRange;
          const index = g.index!;
          deepStrictEqual(index.array.subarray(start, start + count), indices, label);

          // Three only uploads an existing buffer when its version changes.
          // A correct temporary JS array can still leave stale GPU triangles.
          if (index.version !== version) {
            if (version < 0 || !index.updateRanges.length) uploaded.set(index.array);
            else
              for (const range of index.updateRanges) {
                uploaded.set(index.array.subarray(range.start, range.start + range.count), range.start);
              }
            index.clearUpdateRanges();
            version = index.version;
          }
          deepStrictEqual(uploaded.subarray(start, start + count), indices, label + ' GPU');
        }
      } finally {
        view.restore();
      }
      expect(mesh.visible).toBe(true);
      expect(g.index!.array).toBe(original);
      expect(g.drawRange).toEqual({ start: 0, count: Infinity });
    }
  }
);
