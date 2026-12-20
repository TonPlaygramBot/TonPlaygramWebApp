import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {
  clearBallMaterialCache,
  createBallPreviewDataUrl,
  getBallMaterial
} from '../webapp/src/utils/ballMaterialFactory.js';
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

test('unprinted colours use cached dielectric pigment without allocating any canvas', () => {
  const red = getBallMaterial({ color: 0xb1262c });
  assert.equal(red.map, null);
  assert.equal(red.color.getHex(), 0xb1262c);
  assert.equal(red.metalness, 0);
  assert.equal(getBallMaterial({ color: 0xb1262c }), red);
  clearBallMaterialCache();
});

test('print on opposite faces, retain one centered HUD badge and put cue spots on all six axes', t => {
  const calls = [];
  const ctx = {};
  for (const name of ['save', 'restore', 'beginPath', 'translate', 'scale', 'arc',
    'fill', 'stroke', 'fillRect', 'fillText', 'ellipse']) {
    ctx[name] = (...args) => calls.push([name, ...args]);
  }
  const called = name => calls.filter(c => c[0] === name);
  const document = globalThis.document;
  t.after(() => {
    clearBallMaterialCache();
    if (document === undefined) delete globalThis.document;
    else globalThis.document = document;
  });
  globalThis.document = { createElement: () => ({
    getContext: () => ctx,
    toDataURL: () => 'image'
  }) };
  const numbered = { color: 0xffc52c, pattern: 'stripe', number: 9 };
  const size = getBallMaterial(numbered).map.image.width;
  assert.deepEqual(called('translate').map(c => c[1] / size), [0.25, 0.75]);
  assert.deepEqual(called('fillText').map(c => c[1]), ['9', '9']);
  assert.equal(called('fillRect').filter(c => c[3] < size).length, 2, 'underlined on both faces');
  calls.length = 0;
  createBallPreviewDataUrl({ ...numbered, size: 128 });
  assert.deepEqual(called('translate'), [['translate', 64, 64]]);
  calls.length = 0;
  getBallMaterial({ pattern: 'cue' });
  const dots = called('ellipse');
  assert.deepEqual(dots.map(c => c[1] / size), [0, 0.25, 0.5, 0.75, 1]);
  const ry = dots[0][4];
  const poles = called('fillRect').slice(1);
  assert.deepEqual(poles, [['fillRect', 0, 0, size, ry], ['fillRect', 0, size - ry, size, ry]]);
});
