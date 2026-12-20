import { it, expect } from 'vitest';
import * as THREE from 'three';
import { buildGameSculpture } from './gameSculpture';
import { gearFor } from './gameGear.js';
import { NFT_GIFTS } from '../../utils/nftGifts.js';

it('builds all game collectibles with centered finite solid geometry within the inspection budget', () => {
  const families = new Set<string>();
  for (const gift of NFT_GIFTS) {
    const { id, color, accent } = gift;
    if (typeof id !== 'string' || typeof color !== 'string' || typeof accent !== 'string')
      throw new Error('Invalid palette in game gift catalog');
    const profile = gearFor(id)!;
    families.add(profile.model);
    const obj = buildGameSculpture({ id, color, accent });
    expect(obj.name).toBe(profile.title);
    const box = new THREE.Box3().setFromObject(obj);
    expect(box.getCenter(new THREE.Vector3()).length(), id).toBeLessThan(0.001);
    const size = box.getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(2.4, 3);
    expect(Math.min(size.x, size.y, size.z)).toBeGreaterThan(0.09);
    const materials = new Set<THREE.Material>();
    let triangles = 0,
      draws = 0;
    obj.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      const geometry = mesh.geometry as THREE.BufferGeometry;
      const position = geometry.getAttribute('position');
      expect(position.count % 3).toBe(0);
      expect(position.array.every(Number.isFinite)).toBe(true);
      expect(geometry.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
      draws++;
      triangles += position.count / 3;
      materials.add(mesh.material);
      geometry.dispose();
    });
    expect(draws).toBe(materials.size);
    expect(draws, id).toBeLessThanOrEqual(7);
    expect(triangles, id).toBeLessThan(30000);
    for (const finish of materials) finish.dispose();
  }
  expect(families.size).toBe(16);
}, 60000);
