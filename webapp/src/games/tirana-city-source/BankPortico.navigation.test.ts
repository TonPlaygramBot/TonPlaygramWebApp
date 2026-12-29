// @vitest-environment node
import { expect, it } from 'vitest';
import * as T from 'three';
import { WORLD } from '../tiranastreets-november/shared/world.mjs';
import { bankFront } from './BankPortico';
import { ReferenceFacades } from './ReferenceFacades';

const id = '236566880';
const bank = WORLD.buildings.find((b) => b.id === id)!;
const only = new Set([id]);

it('insets only the mapped northeast arc and leaves the collision footprint untouched', () => {
  const points = bank.p.map((p) => [...p]);
  points.forEach((p) => Object.freeze(p));
  Object.freeze(points);
  const { shell } = bankFront(points, bank.h)!;
  // The front runs from (-158.17, -51) to (-142.57, -35.09).
  for (const p of [...points.slice(0, 4), ...points.slice(14)]) expect(shell).toContainEqual(p);
  const area = (ring: number[][]) => Math.abs(T.ShapeUtils.area(ring.map(([x, z]) => new T.Vector2(x, z))));
  const recess = area(points) - area(shell);
  expect(recess).toBeGreaterThan(0);
  expect(recess).toBeLessThan(24 * 5);
  expect(bankFront([], bank.h)).toBeUndefined();
  expect(bankFront(points, NaN)).toBeUndefined();
  expect(
    bankFront(
      points.map(([x, z]) => [x + 100, z]),
      bank.h
    )
  ).toBeUndefined();
});

// Probe from the square through the central bays. A legacy wall left in
// front of the recess would still occlude it even with the new piers in place.
function depths(layer: ReferenceFacades) {
  const inward = new T.Vector3(-1, 0, 1).normalize();
  const across = new T.Vector3(1, 0, 1).normalize();
  const start = new T.Vector3(-148.19, 4.2, -45.63).addScaledVector(inward, -10);
  return Array.from({ length: 13 }, (_, i) => {
    const ray = new T.Raycaster(start.clone().addScaledVector(across, (i - 6) * 0.5), inward, 0, 16);
    const hit = ray.intersectObject(layer.group, true)[0];
    expect(hit).toBeDefined();
    return hit.distance;
  });
}

it('exposes the recessed entrance only with the Career opt-in and disposes its batches once', () => {
  const original = JSON.stringify(bank);
  const stock = new ReferenceFacades(WORLD, only);
  const other = new ReferenceFacades(WORLD, only, { bankPortico: true });
  const career = new ReferenceFacades(WORLD, only, { careerDetail: true, bankPortico: true });
  try {
    for (const layer of [stock, other, career]) {
      expect(layer.group.children).toHaveLength(1);
      expect(layer.group.children[0].userData.osmWay).toBe(id);
    }
    expect(stock.group.children[0].userData.bankPortico).toBeFalsy();
    expect(other.group.children[0].userData.bankPortico).toBeFalsy();
    expect(career.group.children[0].userData.bankPortico).toBe(true);
    const baseline = depths(stock);
    expect(depths(other)).toEqual(baseline);
    expect(depths(career).some((d, i) => d > baseline[i] + 0.3)).toBe(true);
    expect(JSON.stringify(bank)).toBe(original);

    const meshes = career.group.children[0].children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[];
    expect(meshes.length).toBeLessThanOrEqual(8);
    const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
    let triangles = 0;
    for (const mesh of meshes) {
      expect(mesh).toBeInstanceOf(T.Mesh);
      expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
      const { geometry, material } = mesh;
      for (const attr of Object.values(geometry.attributes))
        expect(attr.array.every(Number.isFinite)).toBe(true);
      triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
      resources.add(geometry);
      resources.add(material);
      for (const value of Object.values(material)) if (value instanceof T.Texture) resources.add(value);
    }
    expect(triangles).toBeLessThan(14000);
    const disposed = Array(resources.size).fill(0);
    [...resources].forEach((resource, i) => resource.addEventListener('dispose', () => disposed[i]++));
    career.dispose();
    career.dispose();
    expect(career.group.children).toHaveLength(0);
    expect(disposed).toEqual(Array(resources.size).fill(1));
  } finally {
    stock.dispose();
    other.dispose();
    career.dispose();
  }
}, 30000);
