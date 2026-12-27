// @vitest-environment node
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { loadGameFloor, releaseTree } from './gameFloor';
import { VENUE_SITES } from './venueSites.mjs';
import { streetFixture } from './VenueFixtures';

it('renders every outdoor station with bounded geometry and frees all batches on departure', () => {
  for (const site of VENUE_SITES) {
    const root = streetFixture(site);
    const meshes = root.getObjectsByProperty('isMesh', true) as T.Mesh[];
    const release = vi.fn();
    for (const mesh of meshes) mesh.geometry.addEventListener('dispose', release);
    expect(meshes.length).toBeGreaterThan(0);
    expect(meshes.length).toBeLessThanOrEqual(2);
    const bounds = new T.Box3().setFromObject(root);
    expect(bounds.max.y).toBeGreaterThanOrEqual(.75);
    expect(bounds.min.y).toBeGreaterThanOrEqual(-.081);
    if (site.id === 'west') {
      expect(root.getObjectByName('Tennis net')).toBeTruthy();
      expect(bounds.max.x).toBeCloseTo(6.5);
      expect(bounds.max.z).toBeCloseTo(3.3);
    }
    releaseTree(root);
    expect(release).toHaveBeenCalledTimes(meshes.length);
  }
});

it('shows full-size court tennis and a separate waist-high table for ping pong', async () => {
  const controller = new AbortController();
  for (const slug of ['tennisroyal', 'tabletennisroyal']) {
    const floor = await loadGameFloor(slug, controller.signal, () => {});
    const size = new T.Box3().setFromObject(floor.root).getSize(new T.Vector3());
    if (slug === 'tennisroyal') {
      expect(size.x).toBe(16);
      expect(size.z).toBe(32);
    } else {
      expect(size.x).toBeCloseTo(1.56);
      expect(size.z).toBeCloseTo(2.74);
    }
    floor.dispose();
  }
  controller.abort();
});
