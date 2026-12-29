// @vitest-environment node
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { buildingAccessSites, stairTreads, type AccessSite } from '../shared/buildingAccess.mjs';
import { PublicFoyerFittings } from './PublicFoyerFittings';

const sites = buildingAccessSites();
const publicSites = sites.filter((s) => s.kind === 'public-foyer');
const sceneFor = () => {
  const scene = new T.Scene(),
    layer = new PublicFoyerFittings(scene, sites);
  const group = scene.children[0];
  return { scene, layer, group };
};

function measureRoom(site: AccessSite, meshes: T.InstancedMesh[]) {
  const { center, interiorY: floor, entrance, lobbyPoint, half } = site;
  const steps = stairTreads(site);
  const box = new T.Box3(),
    matrix = new T.Matrix4();
  let desk = 0,
    wall = 0,
    triangles = 0,
    clearance = Infinity;
  for (const mesh of meshes) {
    expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
    mesh.geometry.computeBoundingBox();
    triangles += (mesh.count * mesh.geometry.index!.count) / 3;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix);
      if (box.min.y > 2) {
        // An inward-facing shelf hangs on an existing side, above head height.
        wall++;
        const x = center.x + Math.sign(box.min.x) * half;
        expect(site.lobby.filter((p) => p[0] === x)).toHaveLength(2);
        expect(Math.min(Math.abs(box.min.x), Math.abs(box.max.x))).toBeGreaterThan(half - 0.24);
        expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x))).toBeLessThan(half);
        expect(box.min.y).toBeGreaterThanOrEqual(2.15);
        expect(box.max.y).toBeLessThan(site.roofY - floor);
      } else {
        desk++;
        expect(box.min.y).toBeGreaterThanOrEqual(0.55 - 1e-6);
        expect(box.min.x).toBeGreaterThan(half - 1.15 - 0.8);
        expect(box.max.x).toBeLessThan(half - 1.15 + 0.8);
        expect(box.min.z).toBeGreaterThan(-1.1);
        expect(box.max.z).toBeLessThan(1.1);
      }
      box.translate(new T.Vector3(center.x, floor, center.z));
      for (let t = 0; t <= 128; t++) {
        const x = T.MathUtils.lerp(entrance.x, lobbyPoint.x, t / 128);
        const z = T.MathUtils.lerp(entrance.z, lobbyPoint.z, t / 128);
        const dx = Math.max(0, x - box.max.x, box.min.x - x),
          dz = Math.max(0, z - box.max.z, box.min.z - z);
        clearance = Math.min(clearance, Math.hypot(dx, dz));
      }
      for (const step of steps) {
        // Include standing clearance on the tread itself. The final roof
        // walkway directly above a ground-level wall is a separate storey.
        if (
          box.max.y >= step.y - step.h &&
          box.min.y <= step.y + 1.9 &&
          box.max.x >= step.x - step.w / 2 - 0.28 &&
          box.min.x <= step.x + step.w / 2 + 0.28 &&
          box.max.z >= step.z - step.d / 2 - 0.28 &&
          box.min.z <= step.z + step.d / 2 + 0.28
        )
          throw new Error(step.id + ' blocked');
      }
    }
  }
  expect(clearance, site.name).toBeGreaterThan(0.45);
  expect(wall).toBeGreaterThan(3);
  expect(desk).toBeGreaterThan(10);
  expect(triangles).toBeLessThan(3200);
  return triangles;
}

it('fits all twelve mapped public lobbies without changing their doors, stairs or walking surfaces', () => {
  const { layer, group } = sceneFor();
  expect(publicSites).toHaveLength(12);
  const totals = new Map<string, number>();
  for (const site of publicSites) {
    layer.update(site.lobbyPoint, site.interiorY, true);
    expect(group.visible).toBe(true);
    expect(group.position.toArray()).toEqual([site.center.x, site.interiorY, site.center.z]);
    expect(group.children).toHaveLength(2);
    totals.set(site.buildingId, measureRoom(site, group.children as T.InstancedMesh[]));
  }
  expect(new Set(totals.values()).size).toBeGreaterThanOrEqual(4);
  layer.dispose();
});

it('allocates on approach only, reuses batches, skips uploads when stationary and releases on exit', () => {
  const { scene, layer, group } = sceneFor();
  const a = publicSites[0],
    b = publicSites[3];
  for (const site of sites.filter((s) => s.kind !== 'public-foyer'))
    layer.update(site.lobbyPoint, site.interiorY, false);
  layer.update({ ...a.center, x: a.center.x + 19 }, a.interiorY, true);
  expect(group.visible).toBe(false);
  expect(group.children).toHaveLength(0);
  layer.update({ ...a.center, x: a.center.x + 19 }, a.interiorY, false);
  expect(group.visible).toBe(true);
  const meshes = group.children.slice() as T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>[];
  expect(meshes[0].material).toBe(meshes[1].material);
  const versions = () => meshes.map((m) => [m.instanceMatrix.version, m.instanceColor!.version]);
  const first = versions();
  for (let t = 0; t < 120; t++) layer.update(a.center, a.interiorY, true);
  layer.update({ ...a.center, x: a.center.x + 16 }, a.interiorY, true);
  expect(group.visible).toBe(true);
  expect(versions()).toEqual(first);
  layer.update(a.center, a.roofY, false);
  expect(group.visible).toBe(false);
  layer.update(b.center, b.interiorY, false);
  expect(group.visible).toBe(true);
  expect(versions()).not.toEqual(first);
  layer.update(undefined, 0, false);
  expect(group.visible).toBe(false);
  const dispose = vi.fn();
  for (const [i, m] of meshes.entries()) {
    expect(group.children[i]).toBe(m);
    m.addEventListener('dispose', dispose);
    m.geometry.addEventListener('dispose', dispose);
  }
  meshes[0].material.addEventListener('dispose', dispose);
  layer.dispose();
  layer.dispose();
  expect(dispose).toHaveBeenCalledTimes(5);
  expect(scene.children).toHaveLength(0);
});
