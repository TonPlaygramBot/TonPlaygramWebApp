// @vitest-environment jsdom
import * as T from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import { BusinessRoom } from './BusinessRoom';
import { furnish } from './businessFittings';
import { cafeStyle } from './cafeFittings';
import { ShopVisibility } from './ShopVisibility';

const cafe = (name: string, id: string): BusinessDoor => ({
  kind: 'cafe',
  name,
  id,
  trade: 'cafe',
  x: 0,
  z: 0,
  nx: 0,
  nz: 1,
  street: ''
});

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation(() => new T.Texture());
});
afterEach(() => vi.restoreAllMocks());

it.each([
  ['Sophie', 'node/3878110461', 'sophie', 0x185054],
  ['Harli', 'node/10101347122', 'harli', 0xd49526],
  ['Mon Cheri', 'node/2609894078', 'mon', 0x974329],
  ['Mulliri Vjeter', 'node/4437922190', 'mulliri', 0x436353],
  ['Local', 'other', undefined, 0xfff5df]
] as const)(
  'keeps %s walkable and visible from either end without extra material batches',
  (name, id, ref, tint) => {
    const door = cafe(name, id);
    expect(cafeStyle(door, 0)?.ref).toBe(ref);
    const room = new BusinessRoom(157, vi.fn());
    furnish(room, door, 0.4);
    const meshes = room.group.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh);
    const total = () => meshes.reduce((sum, m) => sum + (m.count * m.geometry.index!.count) / 3, 0);
    const full = total();
    expect(full).toBeLessThan(28000);
    expect(meshes.length).toBeLessThanOrEqual(10);
    const color = new T.Color();
    const matchesTint = meshes.some((m) => {
      for (let i = 0; i < m.count; i++) {
        m.getColorAt(i, color);
        if (color.getHex() === tint) return true;
      }
      return false;
    });
    expect(matchesTint).toBe(true);
    const cam = new T.PerspectiveCamera(85, 390 / 844, 0.035, 16);
    for (const flip of [false, true, false]) {
      cam.position.set(0, 1.56, flip ? -0.89 : 2.8);
      cam.rotation.y = flip ? Math.PI : 0;
      room.cull(cam);
      expect(total()).toBeGreaterThan(0);
      expect(total()).toBeLessThan(full * 0.8);
      const v = meshes.map((m) => m.instanceMatrix.version);
      room.cull(cam);
      expect(meshes.map((m) => m.instanceMatrix.version)).toEqual(v);
      for (let z = -0.95; z <= 2.8; z += 0.05) expect(room.clear(0, z)).toBe(true);
      for (const side of [-1, 1]) for (const z of [0, 1.715]) expect(room.clear(side * 1.83, z)).toBe(false);
    }
    room.dispose();
    expect(room.group.children).toHaveLength(0);
  }
);

it('does not fit a coffee bar to a namesake shop or infer the Harli branch', () => {
  expect(cafeStyle({ ...cafe('Mon Cheri', 'a'), kind: 'apparel', trade: 'clothes' }, 0)).toBeUndefined();
  expect(cafeStyle(cafe('Harli', 'unverified'), 0)?.ref).toBeUndefined();
});

it('restores instance colours and order at frustum edges after a turn, resize and return', () => {
  const fixture = new T.InstancedMesh(
    new T.BoxGeometry().translate(0, 0.5, 0),
    new T.MeshBasicMaterial(),
    32
  );
  const originals = Array.from({ length: 32 }, (_, i) => {
    const m = new T.Matrix4()
      .makeRotationZ(i * 0.76)
      .scale(new T.Vector3(1, 2, 0.3))
      .setPosition(((i % 8) - 3.5) * 1.5, -1, i < 16 ? -4 : 4);
    fixture.setMatrixAt(i, m);
    fixture.setColorAt(i, new T.Color(i + 1));
    return m;
  });
  const visibility = new ShopVisibility();
  visibility.add(fixture);
  const cam = new T.PerspectiveCamera(69, 0.46, 0.03, 16);
  const frustum = new T.Frustum(),
    v = new T.Matrix4(),
    c = new T.Color();
  const box = new T.Box3();
  for (const a of [0, Math.PI / 2, Math.PI, 0])
    for (const aspect of [0.46, 2.1]) {
      cam.rotation.y = a;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      visibility.update(cam);
      frustum.setFromProjectionMatrix(v.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const ids = originals.flatMap((m, i) =>
        frustum.intersectsBox(box.copy(fixture.geometry.boundingBox!).applyMatrix4(m).expandByScalar(0.002))
          ? [i]
          : []
      );
      expect(fixture.count).toBe(ids.length);
      expect(fixture.visible).toBe(ids.length > 0);
      ids.forEach((id, n) => {
        fixture.getColorAt(n, c);
        expect(c.getHex()).toBe(id + 1);
        fixture.getMatrixAt(n, v);
        expect(v.elements).toEqual(originals[id].elements.map(Math.fround));
      });
    }
  visibility.clear();
  fixture.dispose();
  fixture.geometry.dispose();
  fixture.material.dispose();
});
