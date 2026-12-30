// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BusinessAttendant } from './BusinessAttendant';
import { humanoidBones } from '../humanoidRig.mjs';

function skins(root: T.Object3D) {
  const result: T.SkinnedMesh[] = [];
  root.traverse((o) => {
    if (o instanceof T.SkinnedMesh) result.push(o);
  });
  return result;
}

it.each([0, 1])(
  'shares citizen %i assets, faces the visitor, keeps feet planted and leaves the counter clear',
  async (index) => {
    const loader = new GLTFLoader().register(() => ({
      name: 'stub-image',
      loadTexture: async () => new T.Texture()
    }));
    const data = readFileSync(
      new URL('../../../../../public/assets/tirana-streets/population/citizen-' + index + '.glb', import.meta.url)
    );
    const model = (await loader.parseAsync(Uint8Array.from(data).buffer, '')).scene;
    const sourceBone = humanoidBones(model).get('rightarm')!;
    const original = sourceBone.quaternion.clone();
    const source = vi.fn((id: number) => (id === index ? model : undefined));
    source.mockReturnValueOnce(undefined);
    const clerk = new BusinessAttendant(source, index + 2);
    const shop = new T.Group();
    shop.position.set(10, 3, -80);
    shop.rotation.y = 2;
    shop.add(clerk.group);
    clerk.group.position.z = -2.28;
    expect(clerk.update(0, 6, 0, false)).toBe(false);
    expect(clerk.group.visible).toBe(false);
    expect(clerk.update(0, 6, 0.1, false)).toBe(false);
    expect(clerk.update(0, 6, 0.2, false)).toBe(true);
    expect(clerk.group.visible).toBe(true);

    const borrowed = skins(model),
      owned = skins(clerk.group);
    const localBounds = new T.Box3();
    const sampleBody = () => {
      shop.updateMatrixWorld(true);
      const inverse = clerk.group.matrixWorld.clone().invert();
      const point = new T.Vector3();
      for (const object of owned) {
        const matrix = new T.Matrix4().multiplyMatrices(inverse, object.matrixWorld);
        const count = object.geometry.attributes.position.count;
        for (let i = 0; i < count; i++)
          localBounds.expandByPoint(object.getVertexPosition(i, point).applyMatrix4(matrix));
      }
    };
    sampleBody();
    expect(owned.length).toBeGreaterThan(0);
    for (const [i, mesh] of owned.entries()) {
      expect(mesh.geometry).toBe(borrowed[i].geometry);
      expect(mesh.material).toBe(borrowed[i].material);
      expect(mesh.skeleton).not.toBe(borrowed[i].skeleton);
    }
    const bones = humanoidBones(clerk.group);
    const position = (joint: string) =>
      clerk.group.worldToLocal(bones.get(joint)!.getWorldPosition(new T.Vector3()));
    const foot = position('rightfoot');
    expect(position('leftarm').x).toBeGreaterThan(position('rightarm').x);
    expect(position('lefthand').y).toBeLessThan(1.05);
    expect(position('righthand').y).toBeLessThan(1.05);

    let highest = 0,
      ticks = 0;
    const bounds = new T.Box3();
    for (let frame = 0; frame < 180; frame++) {
      if (!clerk.update(1.5, 2, 1 / 60, false)) continue;
      ticks++;
      if (ticks % 8 === 0) sampleBody();
      highest = Math.max(highest, position('righthand').y);
      expect(position('rightfoot').distanceTo(foot)).toBeLessThan(0.0001);
      for (const name of ['righthand', 'righthandmiddle3', 'lefthandmiddle3', 'rightforearm'])
        bounds.expandByPoint(position(name));
    }
    expect(localBounds.min.y).toBeCloseTo(0, 3);
    expect(localBounds.max.y).toBeCloseTo(1.74, 2);
    expect(localBounds.min.z).toBeGreaterThan(-0.3);
    expect(localBounds.max.z).toBeLessThan(0.46);
    expect(ticks).toBeLessThanOrEqual(60);
    expect(highest).toBeGreaterThan(1.37);
    expect(position('righthand').y).toBeLessThan(1.05);
    expect(bounds.min.z).toBeGreaterThan(-0.38);
    expect(bounds.max.z).toBeLessThan(0.46);
    const head = bones.get('head')!,
      look = head.quaternion.clone();
    for (let frame = 0; frame < 60; frame++) clerk.update(-1.5, 2, 1 / 60, false);
    expect(look.angleTo(head.quaternion)).toBeGreaterThan(0.7);
    expect(clerk.update(1, 1, 0.1, true)).toBe(true);
    expect(clerk.update(-1, 3, 0.5, true)).toBe(false);
    expect(clerk.update(-1, 3, 0.01, false)).toBe(true);
    expect(source).toHaveBeenCalledTimes(2);
    expect(sourceBone.quaternion.equals(original)).toBe(true);
    const releases = Array.from(new Set(owned.map((m) => m.skeleton)), (s) => vi.spyOn(s, 'dispose'));
    const shared = vi.spyOn(borrowed[0].skeleton, 'dispose');
    const geometry = vi.spyOn(borrowed[0].geometry, 'dispose');
    const material = vi.spyOn(borrowed[0].material as T.Material, 'dispose');
    clerk.dispose();
    clerk.dispose();
    for (const release of releases) expect(release).toHaveBeenCalledTimes(1);
    for (const release of [shared, geometry, material]) expect(release).not.toHaveBeenCalled();
    expect(shop.children).toHaveLength(0);
    expect(clerk.update(0, 3, 0.4, false)).toBe(false);
  }
);

it('does not retry a broken rig or retain its scene', () => {
  const source = vi.fn(() => new T.Group());
  const clerk = new BusinessAttendant(source, 1);
  expect(clerk.update(1, 3, 0, false)).toBe(false);
  expect(clerk.update(1, 3, 1, false)).toBe(false);
  expect(source).toHaveBeenCalledTimes(1);
  expect(clerk.group.visible).toBe(false);
  expect(clerk.group.children).toHaveLength(0);
});

it('keeps the greeting, wrist and breathing in phase across draw rates', async () => {
  const loader = new GLTFLoader().register(() => ({
    name: 'stub-image',
    loadTexture: async () => new T.Texture()
  }));
  const data = readFileSync(
    new URL('../../../../../public/assets/tirana-streets/population/citizen-0.glb', import.meta.url)
  );
  const model = (await loader.parseAsync(Uint8Array.from(data).buffer, '')).scene;
  const runs = [30, 60, 90, 120].map(rate => {
    const clerk = new BusinessAttendant(() => model, 0);
    clerk.update(0, 5, 0, false);
    const bones = humanoidBones(clerk.group);
    const wrist = bones.get('righthand')!;
    const neck = bones.get('neck')!;
    const neutral = wrist.quaternion.clone();
    const samples = [];
    for (let i = 0; i < rate * 2; i++) {
      if (!clerk.update(1.2, 2, 1 / rate, false)) continue;
      samples.push([wrist.quaternion.angleTo(neutral), neck.quaternion.y, bones.get('spine1')!.quaternion.x]);
    }
    expect(samples).toHaveLength(40);
    expect(Math.max(...samples.map(([angle]) => angle))).toBeGreaterThan(.1);
    expect(wrist.quaternion.angleTo(neutral)).toBeLessThan(.001);
    clerk.dispose();
    return samples;
  });
  for (const samples of runs.slice(1)) expect(samples).toEqual(runs[0]);
});
