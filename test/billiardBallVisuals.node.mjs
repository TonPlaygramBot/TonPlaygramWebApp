import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { resolvePoolRoyalCueStrike } from '../webapp/src/pages/Games/poolRoyaleSpinUtils.js';
import {
  createBallContactShadow,
  integrateBallRotation,
  syncBallContactShadow
} from '../webapp/src/pages/Games/shared/billiardBallVisuals.js';

const radius = 1.4;
function strike(x, y) {
  const { velocity, omega } = resolvePoolRoyalCueStrike({
    direction: { x: 0, y: 1 }, speed: 1, radius, spin: { x, y }
  });
  return {
    mesh: new THREE.Object3D(),
    vel: new THREE.Vector2(velocity.x, velocity.y),
    omega: new THREE.Vector3(omega.x, omega.y, omega.z)
  };
}

test('stun slides, draw reverses the turn, and English turns around the vertical axis', () => {
  const stun = strike(0, 0), follow = strike(0, 0.75), draw = strike(0, -0.75);
  const side = strike(0.75, 0);
  for (const ball of [stun, follow, draw, side]) {
    const { omega, vel } = ball;
    const previous = [omega.clone(), vel.clone()];
    integrateBallRotation(ball, 1);
    assert.deepEqual([omega, vel], previous);
  }
  assert.ok(stun.vel.y > 0);
  assert.ok(stun.mesh.quaternion.equals(new THREE.Quaternion()));
  assert.ok(follow.mesh.quaternion.x > 0 && draw.mesh.quaternion.x < 0);
  assert.ok(side.mesh.quaternion.y > 0 && side.mesh.quaternion.x === 0);
  const resting = side.mesh.quaternion.clone();
  side.vel.set(0, 0);
  integrateBallRotation(side, 1);
  assert.ok(side.mesh.quaternion.equals(resting));
});

test('table-axis turns compose across substeps after a change of direction', () => {
  const ball = strike(-0.4, 0.5);
  ball.mesh.rotation.z = 1.3;
  const expected = ball.mesh.quaternion.clone().premultiply(
    new THREE.Quaternion().setFromAxisAngle(ball.omega.clone().normalize(), ball.omega.length())
  );
  for (let i = 0; i < 8; i++) integrateBallRotation(ball, 1 / 8);
  assert.ok(ball.mesh.quaternion.angleTo(expected) < 1e-7);
  const rolling = strike(0, 0);
  rolling.omega.set(rolling.vel.y / radius, 0, 0);
  integrateBallRotation(rolling, 1);
  assert.ok(Math.abs(rolling.mesh.rotation.x - rolling.vel.y / radius) < 1e-9);
});

test('cloth shadow fades to a transparent edge and follows lift, playback and pocket visibility', () => {
  const { geometry, material } = createBallContactShadow(radius);
  const color = geometry.getAttribute('color');
  assert.ok(color.getW(0) > 0.7 && color.getW(color.count - 1) < 1e-6);
  for (let i = 1; i < color.count; i++) assert.ok(color.getW(i) <= color.getW(i - 1) + 1e-6);
  assert.equal(material.depthWrite, false);
  assert.equal(material.vertexColors, true);
  const shadow = new THREE.Mesh(geometry, material);
  const mesh = new THREE.Object3D();
  const sync = (active = true) => syncBallContactShadow({ mesh, shadow }, radius, 0, radius, active);
  mesh.position.set(1, radius, 2);
  sync();
  assert.deepEqual(shadow.position.toArray(), [1, 0, 2]);
  assert.equal(shadow.scale.x, 1);
  assert.equal(material.opacity, 1);
  mesh.position.set(-1, radius * 2, 5);
  sync();
  assert.deepEqual(shadow.position.toArray(), [-1, 0, 5]);
  assert.ok(shadow.scale.x > 1 && material.opacity < 0.5);
  mesh.position.y = radius;
  mesh.scale.setScalar(0.8);
  sync();
  assert.equal(material.opacity, 1);
  assert.equal(shadow.scale.x, 0.8);
  sync(false);
  assert.equal(shadow.visible, false);
  mesh.visible = false;
  sync();
  assert.equal(shadow.visible, false);
  geometry.dispose();
  material.dispose();
});
