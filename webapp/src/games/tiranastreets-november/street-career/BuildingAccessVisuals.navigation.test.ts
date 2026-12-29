// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest';
import * as T from 'three';
import { buildingAccessSites } from '../shared/buildingAccess.mjs';
import { BuildingAccessVisuals } from './BuildingAccessVisuals';
import { createResidentialBuildingForSite, releaseResidentialBuilding } from './residentialAssets';
import type { StreetSimulation } from './StreetSimulation.mjs';

vi.mock('./residentialAssets', () => ({
  createResidentialBuildingForSite: vi.fn(),
  releaseResidentialBuilding: vi.fn(),
  setResidentialDoorOpen: vi.fn()
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const sites = buildingAccessSites();
const home = sites.find(site => site.kind === 'house')!;
const bank = sites.find(site => site.kind === 'bank')!;
function fixture() {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  const scene = new T.Scene();
  const sim = {
    player: { x: home.entrance.x, z: home.entrance.z }, body: { y: home.interiorY },
    world: { royaleRoofStairs: [], residentialRoofStairs: [] },
    state: { mode: 'solo' }, access: { parachute: { open: false } }
  } as unknown as StreetSimulation;
  const view = new BuildingAccessVisuals(scene, undefined, [home, bank]);
  return { scene, sim, view };
}

test('one scan inherits the closest mapped site, leaves doors alone and releases each cut once', () => {
  const { scene, view } = fixture();
  const shell = new T.Group(), inset = new T.Group(), door = new T.Group();
  let reads = 0;
  Object.defineProperty(shell.userData, 'osmWay', { get() { reads++; return Number(home.buildingId); } });
  inset.userData.buildingId = bank.buildingId;
  door.name = 'residential_entry_door';
  const material = new T.MeshStandardMaterial();
  const facade = new T.Mesh(undefined, material), panel = new T.Mesh(undefined, [material, material]);
  const leaf = new T.Mesh(undefined, material), neighbour = new T.Mesh(undefined, material);
  shell.add(new T.Group().add(facade), inset.add(panel), door.add(leaf));
  scene.add(shell, neighbour);
  view.update(0);
  expect(reads).toBe(1);
  expect(facade.material.customProgramCacheKey()).toContain(home.id);
  expect(panel.material.every(m => m.customProgramCacheKey().includes(bank.id))).toBe(true);
  expect(leaf.material).toBe(material);
  expect(neighbour.material).toBe(material);
  const release = vi.spyOn(facade.material, 'dispose');
  const original = vi.spyOn(material, 'dispose');
  const late = new T.Mesh(undefined, material);
  shell.add(late);
  view.update(2);
  expect(reads).toBe(1);
  expect(late.material).toBe(material);
  view.update(3.1);
  expect(reads).toBe(2);
  expect(late.material.customProgramCacheKey()).toContain(home.id);
  view.dispose();
  expect(facade.material).toBe(material);
  expect(panel.material).toEqual([material, material]);
  expect(release).toHaveBeenCalledOnce();
  expect(original).not.toHaveBeenCalled();
});

test('a loaded residence hides only its exterior, including later arrivals, and leaves the distant shell intact', async () => {
  const { scene, sim, view } = fixture();
  const model = new T.Group(), wall = new T.Mesh(undefined, new T.MeshStandardMaterial());
  model.add(wall);
  vi.mocked(createResidentialBuildingForSite).mockResolvedValueOnce(model);
  const shell = new T.Group(), hidden = new T.Group(), late = new T.Group();
  for (const group of [shell, hidden, late]) group.userData.buildingId = home.buildingId;
  hidden.visible = false;
  scene.add(shell, hidden);
  view.update(0, sim);
  expect(shell.visible).toBe(true);
  await Promise.resolve();
  view.update(1, sim);
  expect(wall.material.customProgramCacheKey()).toContain(home.id);
  expect(model.visible).toBe(true);
  expect(shell.visible).toBe(false);
  scene.add(late);
  view.update(3.1, sim);
  expect(late.visible).toBe(false);
  sim.player.x += 500;
  view.update(4, sim);
  expect(model.visible).toBe(false);
  expect(shell.visible && late.visible).toBe(true);
  expect(hidden.visible).toBe(false);
  sim.player.x -= 500;
  view.update(5, sim);
  expect(shell.visible).toBe(false);
  view.dispose();
  expect(shell.visible).toBe(true);
  expect(hidden.visible).toBe(false);
  expect(releaseResidentialBuilding).toHaveBeenCalledExactlyOnceWith(model);
});

test('a failed residence keeps the original mapped shell and its working opening', async () => {
  const { scene, sim, view } = fixture();
  const mesh = new T.Mesh(undefined, new T.MeshStandardMaterial());
  mesh.userData.osmWay = home.buildingId;
  scene.add(mesh);
  vi.mocked(createResidentialBuildingForSite).mockRejectedValueOnce(new Error('missing asset'));
  view.update(0, sim);
  await Promise.resolve();
  view.update(4, sim);
  expect(view.assetErrors[0]).toContain('missing asset');
  expect(mesh.visible).toBe(true);
  expect(mesh.material.customProgramCacheKey()).toContain(home.id);
  view.dispose();
});
