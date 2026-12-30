// @vitest-environment node
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { CityFacades } from './cityVisuals';

// Three brick-block plots. The intervening low buildings are ineligible.
vi.mock('./shared/engine.mjs', () => ({
  WORLD: { buildings: [-15, -35, -55, -80, -105].map((z, i) => ({
    id: 'test-' + i, h: i % 2 ? 2 : 12,
    p: [[-10,z-10], [10,z-10], [10,z+10], [-10,z+10]]
  })) },
  insidePolygon: () => true
}));
vi.mock('../tirana-city-source/housingRegistry.mjs', () => ({ AGED_HOUSING_IDS: new Set() }));
vi.mock('../tirana-city-source/registry.mjs', () => ({ INSTITUTION_BUILDING_IDS: new Set() }));
vi.mock('../tirana-street-life/registry.mjs', () => ({ REAL_STOREFRONT_BUILDING_IDS: new Set(), FUEL_CANOPY_IDS: new Set() }));
vi.mock('../tirana-landmarks/nativeLocations.mjs', () => ({ nativeReplacementIds: () => new Set() }));
vi.mock('./street-career/cityEconomyDefinitions.mjs', () => ({ ECONOMY_RESIDENCE_IDS: new Set() }));

function fixture() {
  const source = new T.Group(), block = new T.Group();
  block.name = 'brick_block'; // single source also exercises the fallback LOD
  source.add(block);
  const frame = new T.Mesh(new T.BoxGeometry(1, 2, 1));
  frame.position.x = 3;
  block.add(new T.Mesh(new T.BoxGeometry(10, 8, 4)), new T.Mesh(new T.BoxGeometry(3, 3, 2)), frame);
  const facades = new CityFacades(source);
  return { facades, parts: facades.group.children as T.InstancedMesh[] };
}

function position(part: T.InstancedMesh, index = 0) {
  const matrix = new T.Matrix4();
  part.getMatrixAt(index, matrix);
  return new T.Vector3().setFromMatrixPosition(matrix);
}

it('shares only equal transforms within one LOD and keeps each primitive’s culling bounds', () => {
  const { facades, parts } = fixture();
  const [walls, glass, frame, distant, distantGlass] = parts;
  facades.update({ x: 0, z: 0 }, .2, false);
  expect(parts.map(p => p.count)).toEqual([2, 2, 2, 1, 1, 1]);
  expect(walls.instanceMatrix).toBe(glass.instanceMatrix);
  expect(distant.instanceMatrix).toBe(distantGlass.instanceMatrix);
  expect(walls.instanceMatrix).not.toBe(distant.instanceMatrix);
  expect(walls.instanceMatrix).not.toBe(frame.instanceMatrix);
  expect(position(walls).x).toBe(0);
  expect(position(frame).x).toBeCloseTo(3 * 18.8 / 10);
  expect(position(glass, 1).z).toBe(-55);
  expect(position(distant).z).toBe(-105);
  expect(walls.boundingSphere!.radius).toBeGreaterThan(glass.boundingSphere!.radius);
});

it('skips stable refreshes, then updates ordering, LOD, bounds and visibility on re-entry', () => {
  const { facades, parts } = fixture();
  const [walls, glass, , distant] = parts;
  const refresh = (z: number, battery = false) => facades.update({ x: 0, z }, .2, battery);
  refresh(0);
  const versions = () => parts.map(p => p.instanceMatrix.version);
  const before = versions();
  const bounds = vi.spyOn(walls, 'computeBoundingSphere');
  refresh(-3); // past the movement threshold, identical slots
  expect(versions()).toEqual(before);
  expect(bounds).not.toHaveBeenCalled();
  refresh(-37);
  expect(position(glass).z).toBe(-55);
  expect(position(walls, 1).z).toBe(-15);
  expect(bounds).toHaveBeenCalledOnce();
  refresh(0, true);
  expect(walls.count).toBe(1);
  expect(walls.boundingSphere!.center.z).toBeCloseTo(-15);
  expect(distant.count).toBe(2);
  expect(position(distant).z).toBe(-55);
  refresh(2500);
  expect(parts.every(part => part.count === 0 && !part.visible)).toBe(true);
  refresh(0);
  expect(parts.every(part => part.visible)).toBe(true);
  expect(versions()[0]).toBeGreaterThan(before[0]);
  expect(position(glass, 1).z).toBe(-55);
});
