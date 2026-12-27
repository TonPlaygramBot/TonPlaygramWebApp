import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { createPoolRoyalCue, posePoolRoyalCue } from '../webapp/src/pages/Games/shared/createPoolRoyalCue.ts';
import { createBilliardCueShadow } from '../webapp/src/pages/Games/shared/billiardCueShadow.js';
import { poolRoyaleCuePose } from '../webapp/src/pages/Games/poolRoyaleCueClearance.js';

const radius = 0.0525, tipRadius = 0.009;
const ball = new THREE.Vector3(0, radius, 0);
function createCue(snooker) {
  return createPoolRoyalCue({ ballRadius: radius, length: 1.5, tipRadius, snooker });
}

for (const snooker of [false, true]) {
  test(`${snooker ? 'Snooker' : 'Pool'} handle trim ends inside the rounded butt`, () => {
    const cue = createCue(snooker);
    const trim = cue.body.children.find(mesh => mesh.userData.isCueStripe);
    const end = new THREE.Box3().setFromObject(trim, true).max.z;
    assert.ok(Math.abs(end - cue.buttLocal.z) < 1e-6);
  });

  test(`${snooker ? 'Snooker' : 'Pool'} leather crown touches the selected ball surface at impact`, () => {
    const cue = createCue(snooker);
    const leather = cue.body.getObjectByName('CueLeather');
    const length = cue.tipLocal.distanceTo(cue.buttLocal);
    assert.ok(Math.abs(length - 1.5375) < 1e-8);
    const positions = leather.geometry.attributes.position;
    // Test the actual mesh, not just the calculated marker used by the solver.
    for (const [x, y, elevation] of [[0, 0, 0], [0.42, -0.5, 0.2], [-0.52, 0.35, 0.34]]) {
      const pose = poolRoyaleCuePose({
        radius, tipRadius, length, ball, spin: { x, y }, aim: { x: 0.6, z: -0.8 }, elevation, pull: 0
      });
      const back = new THREE.Vector3().copy(pose.back), tip = new THREE.Vector3().copy(pose.tip);
      posePoolRoyalCue(cue.body, back, tip, cue.tipLocal, cue.buttLocal);
      cue.body.updateMatrixWorld(true);
      let gap = Infinity;
      const vertex = new THREE.Vector3();
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i).applyMatrix4(leather.matrixWorld);
        gap = Math.min(gap, vertex.distanceTo(ball) - radius);
      }
      assert.ok(gap >= -1e-7 && gap < tipRadius * 0.005, `distance to ball was ${gap}`);
    }
    const ferrule = cue.body.getObjectByName('CueFerrule');
    assert.equal(ferrule.material.metalness > 0.5, snooker);
  });
}

test('rebuilding the cue uses the same chalk grain without a canvas', () => {
  const texture = () => createCue(false).body.getObjectByName('CueLeather').material.map.image.data;
  const bytes = texture();
  assert.deepEqual(bytes, texture());
  assert.ok(bytes.some((n, i) => i % 4 === 0 && n !== bytes[0]));
});

test('projected shaft shadow moves, fades with lift, clips at the rails and hides with the cue', () => {
  const cue = new THREE.Group();
  const { shadow, sync } = createBilliardCueShadow(cue, new THREE.Vector3(0, 0, -0.75),
    new THREE.Vector3(0, 0, 0.75), radius, 0, 1, 1.25);
  cue.position.y = radius;
  sync();
  const { color, position } = shadow.geometry.attributes;
  const center = (position.count - 1) / 2;
  const low = color.getW(center);
  assert.ok(low > 0 && shadow.visible);
  assert.ok(Math.abs(position.getX(center)) < 1e-8);
  const version = position.version;
  sync();
  assert.equal(position.version, version);
  cue.position.set(0.1, radius * 4, 0);
  cue.rotation.y = Math.PI / 2;
  sync();
  assert.ok(Math.abs(position.getX(center) - 0.1) < 1e-6);
  assert.ok(color.getW(center) > 0 && color.getW(center) < low);
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.abs(position.getX(i)) <= 0.5);
    assert.ok(Math.abs(position.getZ(i)) <= 0.625);
    if (Math.abs(position.getX(i)) === 0.5) assert.equal(color.getW(i), 0);
  }
  cue.visible = false;
  sync();
  assert.equal(shadow.visible, false);
});
