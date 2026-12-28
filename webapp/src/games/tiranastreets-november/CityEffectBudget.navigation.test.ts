// @vitest-environment node
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { MissileVisuals } from './MissileVisuals';
import { LudoImpactVisuals } from './LudoImpactVisuals';
import { createLudoMissileFx, LUDO_IMPACT_DURATION } from '../../utils/ludoMissilePresentation';

// Importing the aircraft or impact visuals must not evaluate the truck,
// ammunition and drone data used only by Ludo.
vi.mock('../../assets/ludo-presentation.json', () => {
  throw new Error('Loaded the full Ludo mesh catalog on the city path');
});

const shot = { x: 5, y: 7, z: 11, direction: { x: 0, y: 0, z: 1 } };

it('allocates no idle meshes and shows the complete authored model on the first valid frame', () => {
  const scene = new T.Group();
  const missiles = new MissileVisuals(scene, 2);
  const hits = new LudoImpactVisuals(scene);
  for (let frame = 0; frame < 60; frame++) {
    missiles.update([]);
    hits.update(1 / 60);
  }
  missiles.update([{ ...shot, x: NaN }]);
  expect(scene.children).toHaveLength(0);
  missiles.update([shot]);
  expect(scene.children).toHaveLength(7);
  expect(scene.children.every(mesh => mesh.visible && (mesh as T.InstancedMesh).count === 1)).toBe(true);
  expect(missiles.mesh.name).toBe('Tirana:Ludo-missile-missile-olive');
  const matrix = new T.Matrix4();
  missiles.mesh.getMatrixAt(0, matrix);
  expect(new T.Vector3().setFromMatrixPosition(matrix).toArray()).toEqual([5, 7, 11]);
  expect(new T.Vector3(1, 0, 0).transformDirection(matrix).z).toBeCloseTo(1);

  const mesh = missiles.mesh;
  missiles.update([shot, shot, shot]);
  expect(mesh.count).toBe(2);
  const version = mesh.instanceMatrix.version;
  missiles.update([]);
  missiles.update([]);
  expect(mesh.instanceMatrix.version).toBe(version);
  expect(mesh.count).toBe(0);
  expect(mesh.visible).toBe(false);
  missiles.update([shot]);
  expect(mesh.visible).toBe(true);
  expect(missiles.mesh).toBe(mesh);
  const release = vi.fn();
  mesh.addEventListener('dispose', release);
  missiles.dispose();
  hits.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});

it.each([3, 4])('keeps the first impact frame, reset and idle buffers stable at capacity %i', capacity => {
  const scene = new T.Group();
  const hits = new LudoImpactVisuals(scene, capacity);
  for (let i = 0; i <= capacity; i++) hits.spawn({ ...shot, x: i }, 3);
  hits.update(1);
  expect(scene.children).toHaveLength(13);
  const flash = scene.children[0] as T.InstancedMesh;
  const alpha = flash.geometry.getAttribute('impactAlpha') as T.InstancedBufferAttribute;
  const matrix = new T.Matrix4();
  flash.getMatrixAt(0, matrix);
  expect(matrix.elements[12]).toBeCloseTo(1);
  expect(flash.count).toBe(capacity);
  expect(alpha.getX(0)).toBe(1);
  const versions = [flash.instanceMatrix.version, alpha.version];
  hits.update(LUDO_IMPACT_DURATION + 0.01);
  hits.update(1 / 60);
  expect([flash.instanceMatrix.version, alpha.version]).toEqual(versions);
  expect(flash.visible).toBe(false);
  expect(flash.count).toBe(0);
  hits.spawn(shot, 2);
  hits.update(1 / 60);
  expect(flash.visible).toBe(true);
  expect(flash.count).toBe(1);
  hits.reset();
  expect(flash.count).toBe(0);
  const release = vi.fn();
  flash.addEventListener('dispose', release);
  hits.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});

it('supports the trail-free model without importing the other Ludo assets', () => {
  const fx = createLudoMissileFx({ withTrail: false });
  expect(fx.trail).toHaveLength(0);
  expect(fx.root.children[0].children.map(m => m.name)).toEqual(['missile-olive', 'missile-steel']);
  fx.root.children[0].userData.dispose();
});
