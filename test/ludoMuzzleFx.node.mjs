import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { createLudoMuzzleFx } from '../webapp/src/utils/ludoMuzzleFx.ts';

const x = new T.Vector3(1, 0, 0);
const z = new T.Vector3(0, 0, 1);
const origin = new T.Vector3(.2, .6, -.5);
const target = new T.Vector3(.8, .2, .4);

test('Ludo flash follows the live bore through recoil on both mount types, with an unmounted fallback', () => {
  const fx = createLudoMuzzleFx(.0038, 116.48);
  const [flash] = fx.root.children;
  const seat = new T.Group(), muzzle = new T.Object3D();
  seat.rotation.y = -Math.PI / 2;
  seat.add(muzzle);
  fx.update(0, 0, false, origin, target);
  assert.equal(fx.root.visible, false);
  for (const mount of [{ muzzle }, { muzzle, muzzleForward: z }, null]) {
    const axis = mount?.muzzleForward ?? x;
    for (const t of [0, 15, 30]) {
      muzzle.rotation.z = .026 * (1 - t / 94);
      const position = origin.clone().addScaledVector(z, -.001 * t);
      fx.update(t, 0, true, position, target, mount);
      const bore = mount ? axis.clone().applyQuaternion(muzzle.getWorldQuaternion(new T.Quaternion()))
        : target.clone().sub(position).normalize();
      assert.ok(flash.visible && fx.root.visible);
      assert.ok(flash.position.equals(position));
      assert.ok(x.clone().applyQuaternion(flash.quaternion).distanceTo(bore) < 1e-6);
    }
  }
  fx.dispose();
});

test('smoke leaves the barrel independently, persists between shots, then fades without a new shot', () => {
  const cadence = 116.48;
  const fx = createLudoMuzzleFx(.0032, cadence);
  const [flash, first, second] = fx.root.children;
  const mount = { muzzle: new T.Object3D() };
  fx.update(4, 0, true, origin, target, mount);
  const initialSize = first.scale.x;
  mount.muzzle.rotation.y = Math.PI;
  fx.update(80, 0, true, target, origin, mount);
  assert.equal(flash.visible, false);
  assert.equal(first.visible, true);
  assert.ok(first.scale.x > initialSize && first.position.x > origin.x && first.position.y > origin.y);
  assert.equal(first.position.z, origin.z);
  const opacity = first.material.opacity;
  fx.update(cadence + 7, 1, true, target, origin, mount);
  assert.ok(flash.visible && first.visible && second.visible);
  assert.ok(second.position.x < target.x && first.position.x > origin.x);
  fx.update(cadence * 2, 2, false, target, origin, mount);
  assert.ok(!flash.visible && first.visible && first.material.opacity < opacity);
  fx.update(1200, 10, false, target, origin, mount);
  assert.equal(fx.root.visible, false);
  fx.dispose();
});

test('burst uses bounded reusable effects, with no shadow or depth writes and one disposal per resource', () => {
  const fx = createLudoMuzzleFx(.004, 116.48);
  const resources = new Set();
  fx.root.traverse(node => {
    if (!node.material) return;
    assert.ok(!node.castShadow && !node.material.depthWrite);
    resources.add(node.material);
    resources.add(node.material.map);
    if (node.isMesh) resources.add(node.geometry);
  });
  for (let i = 0; i < 30; i++) fx.update(i * 116.48 + 20, i, true, origin, target);
  assert.equal(fx.root.children.filter(node => node.isSprite).length, 3);
  const disposed = new Set();
  for (const resource of resources) resource.addEventListener('dispose', () => {
    assert.ok(!disposed.has(resource));
    disposed.add(resource);
  });
  fx.dispose();
  assert.equal(disposed.size, resources.size);
});
