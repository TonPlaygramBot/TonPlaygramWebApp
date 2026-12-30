// @vitest-environment node
import { expect, it } from 'vitest';
import * as T from 'three';
import { cityAltitude } from '../tirana-east/cityTerrain.mjs';
import { squarePathContact } from '../tirana-environment/squarePavingContact';
import { StaticCityView } from '../tiranastreets-november/street-career/StaticCityView';
import { WORLD } from '../tiranastreets-november/shared/world.mjs';
import { UrbanRoadCells } from './UrbanRoadCells';

it('keeps every camera-facing triangle of the central district through relief, turns and cache eviction', () => {
  const layer = new UrbanRoadCells(false, true, squarePathContact(WORLD), true);
  const view = new StaticCityView();
  layer.streetView = view;
  const district = layer['districts'].find((d) => d.key === '0:0')!;
  layer['viewer'] = { x: 88, z: 495 };
  layer['selectedDistricts'].add(district);
  try {
    for (const _ of layer['buildDistrict'](district)) {
      /* drain just this district */
    }
    const batches = district.root!.children.flatMap((mesh) => {
      if (!(mesh instanceof T.Mesh) || !mesh.geometry.index) return [];
      const g: T.BufferGeometry = mesh.geometry;
      const normal = g.getAttribute('normal'),
        p = g.getAttribute('position');
      expect(normal.normalized).toBe(true);
      expect(normal.array).toBeInstanceOf(Uint8Array);
      const lifted = Array.from({ length: p.count }, (_, i) => {
        if (normal.getX(i) !== 0 || normal.getY(i) !== 1 || normal.getZ(i) !== 0) {
          throw new Error('Indexing or walk relief modified the flat normal');
        }
        const v = new T.Vector3().fromBufferAttribute(p, i);
        v.y += cityAltitude(v.x, v.z);
        return v;
      });
      return [{ mesh, g, original: g.index!.array, lifted }];
    });
    expect(batches.length).toBeGreaterThan(1);
    const camera = new T.PerspectiveCamera(74, 390 / 844, 0.15, 2200);
    const box = new T.Box3();
    for (const [x, z, yaw, aspect] of [
      [88, 495, 0, 390 / 844],
      [105, 292, Math.PI, 360 / 800],
      [365, 290, 1.3, 844 / 390]
    ]) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.position.set(x, 1.65, z);
      camera.rotation.y = yaw;
      camera.updateMatrixWorld();
      const terrain = new T.Matrix4().makeTranslation(0, -cityAltitude(x, z), 0);
      const frustum = new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4()
          .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
          .multiply(terrain)
      );
      let kept = 0,
        removed = 0,
        facing = 0;
      view.select(camera);
      try {
        for (const { mesh, g, original, lifted } of batches) {
          const current = g.index!.array;
          const count = mesh.visible ? Math.min(current.length, g.drawRange.count) : 0;
          let cursor = 0;
          for (let i = 0; i < original.length; i += 3) {
            const a = original[i],
              b = original[i + 1],
              c = original[i + 2];
            const inside = frustum.intersectsBox(
              box.makeEmpty().expandByPoint(lifted[a]).expandByPoint(lifted[b]).expandByPoint(lifted[c])
            );
            if (inside) facing++;
            if (
              cursor < count &&
              current[cursor] === a &&
              current[cursor + 1] === b &&
              current[cursor + 2] === c
            ) {
              cursor += 3;
              kept++;
            } else {
              if (inside) throw new Error('An in-view road triangle was lost');
              removed++;
            }
          }
          expect(cursor).toBe(count);
        }
      } finally {
        view.restore();
      }
      expect(kept).toBeGreaterThan(0);
      expect(facing).toBeGreaterThan(0);
      expect(removed).toBeGreaterThan(0);
      for (const { mesh, g, original } of batches) {
        expect(mesh.visible).toBe(true);
        expect(g.drawRange.count).toBe(Infinity);
        expect(g.index!.array).toBe(original);
      }
    }
    expect(view['batches'].size).toBeGreaterThan(0);
    layer['releaseDistrict'](district);
    expect(view['batches'].size).toBe(0);
  } finally {
    layer.dispose();
  }
}, 120000);

it('opts out other modes, preserves draped normals, and never registers a cancelled preparation', () => {
  const layer = new UrbanRoadCells(false);
  const view = new StaticCityView();
  const root = new T.Group();
  const triangle = [0, 0, 0, 0, 0, 1, 1, 0, 0],
    styles = [0, 127, 0, 127, 0, 127];
  const indices = Array.from({ length: 450 * 3 }, (_, i) => i % 3);
  try {
    layer.streetView = view;
    for (const _ of layer['publishSurface'](root, triangle, false, styles, indices)) {
      /* full job */
    }
    const mesh = root.children[0] as T.Mesh;
    expect(view['batches'].size).toBe(0);
    expect(mesh.geometry.getAttribute('normal').array).toBeInstanceOf(Float32Array);
    const job = view.streamRoad(mesh);
    expect(job.next().done).toBe(false);
    expect(mesh.geometry.index!.usage).toBe(T.DynamicDrawUsage);
    job.return();
    expect(view['batches'].size).toBe(0);
    const slope = layer['surfaceMesh']([0, 0, 0, 0, 1, 1, 1, 0, 0], false, styles);
    expect(slope.geometry.getAttribute('normal').getY(0)).toBeCloseTo(Math.SQRT1_2);
    slope.geometry.dispose();
    mesh.geometry.dispose();
  } finally {
    layer.dispose();
  }
});
