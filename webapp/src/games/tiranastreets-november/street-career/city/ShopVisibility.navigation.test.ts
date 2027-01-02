// @vitest-environment node
import * as T from 'three';
import { expect, it } from 'vitest';
import { ShopVisibility } from './ShopVisibility';

function fixtures(count: number) {
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry().translate(0, 0.5, 0),
    new T.MeshBasicMaterial({ transparent: true }),
    count
  );
  for (let i = 0; i < count; i++) mesh.setColorAt(i, new T.Color().setRGB(i, i + 1, i + 2));
  return mesh;
}

it('matches individual Three box tests across whole, crossing and partial fixture blocks', () => {
  const mesh = fixtures(101);
  const matrix = new T.Matrix4();
  const boxes: T.Box3[] = [];
  mesh.geometry.computeBoundingBox();
  for (let i = 0; i < mesh.count; i++) {
    matrix.makeRotationFromEuler(new T.Euler(i * 0.2, i * 0.6, -i * 0.12));
    matrix.scale(new T.Vector3(0.08 + (i % 4) * 0.1, 0.32, 0.08));
    matrix.setPosition(((i % 12) - 5) * 0.35, (i % 9) * 0.34, Math.floor(i / 12) - 4);
    mesh.setMatrixAt(i, matrix);
    mesh.getMatrixAt(i, matrix);
    const box = mesh.geometry.boundingBox!.clone().applyMatrix4(matrix).expandByScalar(0.002);
    // Compare the same Float32 bounds as the static fixture store.
    for (const v of [box.min, box.max]) v.set(Math.fround(v.x), Math.fround(v.y), Math.fround(v.z));
    boxes.push(box);
  }
  const cull = new ShopVisibility();
  cull.add(mesh);
  const original = mesh.instanceMatrix.array.slice();
  const camera = new T.PerspectiveCamera(74, 1, 0.035, 6);
  const frustum = new T.Frustum();
  for (const aspect of [360 / 800, 390 / 844, 844 / 390]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    for (let i = 0; i < 48; i++) {
      const angle = (Math.PI * i) / 24;
      camera.position.set(1.1 * Math.sin(angle), 1.56, 2.8 * Math.cos(angle));
      camera.rotation.set(0.4 * Math.sin(angle), angle, 0, 'YXZ');
      cull.update(camera);
      frustum.setFromProjectionMatrix(
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      );
      const expected = boxes.flatMap((box, j) => (frustum.intersectsBox(box) ? [j] : []));
      expect(mesh.count).toBe(expected.length);
      expect(mesh.visible).toBe(!!expected.length);
      expect(
        expected.every(
          (id, j) =>
            mesh.instanceColor!.getX(j) === id &&
            mesh.instanceMatrix.array
              .subarray(j * 16, j * 16 + 16)
              .every((v, k) => v === original[id * 16 + k])
        )
      ).toBe(true);
    }
  }
  cull.clear();
});

it('keeps the changed suffix pending across a missed upload and avoids rewriting an unchanged prefix', () => {
  const mesh = fixtures(29);
  for (let i = 0; i < mesh.count; i++) {
    const x = i < 4 ? 0 : i < 16 ? 4 : i < 28 ? 0.5 : 9;
    mesh.setMatrixAt(i, new T.Matrix4().makeScale(0.1, 0.1, 0.1).setPosition(x, 0, 0));
  }
  const cull = new ShopVisibility();
  cull.add(mesh);
  const camera = new T.PerspectiveCamera(74, 360 / 800, 0.035, 16);
  const attrs = [mesh.instanceColor!, mesh.instanceMatrix];
  camera.position.set(0, 0, 2);
  cull.update(camera);
  expect(mesh.count).toBe(16);
  for (const attr of attrs) {
    expect(attr.updateRanges).toEqual([{ start: 4 * attr.itemSize, count: 12 * attr.itemSize }]);
  }
  camera.position.x = 9;
  cull.update(camera);
  expect(mesh.count).toBe(1);
  expect(mesh.instanceColor!.getX(0)).toBe(28);
  for (const attr of attrs) {
    expect(attr.updateRanges).toEqual([{ start: 0, count: 16 * attr.itemSize }]);
    attr.clearUpdateRanges();
  }
  const versions = attrs.map((attr) => attr.version);
  camera.position.x = 12;
  cull.update(camera);
  expect(mesh.visible).toBe(false);
  camera.position.x = 9;
  cull.update(camera);
  expect(mesh.count).toBe(1);
  expect(attrs.map((attr) => attr.version)).toEqual(versions);
  expect(attrs.every((attr) => !attr.updateRanges.length)).toBe(true);
  cull.clear();
});
