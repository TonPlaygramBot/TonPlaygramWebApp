// @vitest-environment node
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { ShopfrontDetails } from './ShopfrontDetails';
import { facadeSites, createSiteIndex } from './facadeCore.mjs';

it('keeps pedestrian approaches and the full 22 m search across spatial cell boundaries', () => {
  const x = -48.3,
    z = 48.1;
  const building = {
    id: 1900,
    h: 10,
    p: [
      [x - 5, z],
      [x + 5, z],
      [x + 5, z + 8],
      [x - 5, z + 8]
    ]
  };
  const sites = (gap: number) =>
    facadeSites({
      buildings: [building],
      roads: [{ a: [x - 12, z - gap], b: [x + 12, z - gap], w: 2, walk: true }]
    });
  expect(sites(22)).toMatchObject([{ id: '1900', distance: 22, x }]);
  expect(sites(22.01)).toEqual([]);
  expect(sites(1.2)).toEqual([]);
});

it('keeps decoded shop kits stationary, updates changing selections and releases instance buffers', async () => {
  if (!globalThis.ProgressEvent) vi.stubGlobal('ProgressEvent', class extends Event {});
  const textures = vi
    .spyOn(T.TextureLoader.prototype, 'load')
    .mockImplementation(() => new T.Texture<HTMLImageElement>());
  const world = {
    buildings: Array.from({ length: 41 }, (_, i) => {
      const x = (i - 20) * 12;
      return {
        id: 5000 + i,
        h: 10,
        p: [
          [x - 5, 0],
          [x + 5, 0],
          [x + 5, 8],
          [x - 5, 8]
        ]
      };
    }),
    roads: [{ a: [-300, -7], b: [300, -7], w: 6 }]
  };
  const layer = new ShopfrontDetails(world);
  const select = createSiteIndex(facadeSites(world));
  try {
    const viewer = { x: 1, z: -6 };
    layer.update(0, viewer);
    await layer.ready;
    expect(layer.errors).toEqual([]);
    const meshes = layer.group.children as T.InstancedMesh[];
    expect(meshes.length).toBe(24);
    const versions = () => meshes.map((m) => m.instanceMatrix.version);
    function verify(battery = false) {
      const active = select(viewer, battery ? 135 : 240, battery ? 16 : 48);
      for (const mesh of meshes) {
        const expected = active.filter((site) => site.variant === Number(mesh.name.split(':')[1]));
        expect(mesh.count).toBe(expected.length);
        expect(mesh.visible).toBe(!!mesh.count);
        if (!mesh.count) continue;
        expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: mesh.count * 16 }]);
        expect(mesh.boundingSphere?.isEmpty()).toBe(false);
        const object = new T.Object3D();
        expected.forEach(({ x, z, yaw, width }, i) => {
          object.position.set(x, 0.08, z);
          object.scale.x = Math.min(1, width / 5.5);
          object.rotation.y = yaw;
          object.updateMatrix();
          expect(mesh.instanceMatrix.array.slice(i * 16, (i + 1) * 16)).toEqual(
            Float32Array.from(object.matrix.elements)
          );
        });
      }
    }
    layer.update(0.25, viewer);
    verify();
    const base = versions();
    layer.update(0.5, viewer);
    viewer.x += 0.0001;
    layer.update(0.75, viewer);
    expect(versions()).toEqual(base);
    layer.update(1, viewer, true);
    verify(true);
    viewer.x += 212;
    layer.update(1.25, viewer, true);
    verify(true);
    viewer.x = 700;
    layer.update(1.5, viewer);
    verify();
    viewer.x = 8;
    layer.update(0, viewer);
    verify();
    const disposed = vi.fn();
    meshes.forEach((mesh) => mesh.addEventListener('dispose', disposed));
    layer.dispose();
    layer.dispose();
    expect(disposed).toHaveBeenCalledTimes(24);
  } finally {
    layer.dispose();
    textures.mockRestore();
    vi.unstubAllGlobals();
  }
});
