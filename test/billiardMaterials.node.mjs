import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { createBilliardCueDust } from '../webapp/src/pages/Games/shared/billiardCueDust.js';
import { applyRoyalYarn } from '../webapp/src/pages/Games/poolRoyaleClothDetail.js';
import { resolvePoolRoyalCueStrike } from '../webapp/src/pages/Games/poolRoyaleSpinUtils.js';

const tip = Object.freeze({ x: 1, y: 2, z: 3 });
const aim = new THREE.Vector2(0, 1);
const radius = 0.0286;

test('weak shots and reduced motion skip allocation, strong shots reuse one batch until teardown', t => {
  const motion = { matches: true };
  const previous = globalThis.matchMedia;
  globalThis.matchMedia = () => motion;
  t.after(() => {
    if (previous) globalThis.matchMedia = previous;
    else delete globalThis.matchMedia;
  });
  const table = new THREE.Group();
  const dust = createBilliardCueDust(table, radius);
  dust.spawn(tip, aim, 1, 0);
  motion.matches = false;
  for (const power of [0, 0.71999999, NaN, Infinity]) dust.spawn(tip, aim, power, 0);
  assert.equal(table.children.length, 0);
  dust.spawn(tip, aim, 0.72, 0);
  const batch = table.children[0];
  const { geometry, material } = batch;
  const atlas = material.uniforms.atlas.value;
  assert.equal(geometry.instanceCount, 22);
  assert.equal(atlas.image.data.byteLength, 4096);
  assert.deepEqual(batch.position.toArray(), [1, 2, 3]);
  assert.equal(material.depthWrite, false);
  dust.update(100);
  assert.equal(material.uniforms.ageMs.value, 100);
  dust.update(330);
  assert.equal(batch.visible, false);
  for (let i = 0; i < 100; i++) {
    dust.spawn(tip, aim, 1, 0);
    assert.equal(table.children.length, 1);
    assert.equal(table.children[0], batch);
    assert.equal(batch.material, material);
    assert.equal(material.uniforms.atlas.value, atlas);
    assert.equal(batch.geometry, geometry);
    assert.equal(geometry.instanceCount, 26);
    assert.equal(batch.visible, true);
    dust.update(16, true);
    assert.equal(batch.visible, false);
  }
  dust.spawn(tip, aim, 1, 0);
  motion.matches = true;
  dust.update(16);
  assert.equal(batch.visible, false);
  let releases = 0;
  for (const object of [atlas, geometry, material]) object.addEventListener('dispose', () => releases++);
  dust.dispose();
  dust.dispose();
  motion.matches = false;
  dust.spawn(tip, aim, 1, 0);
  assert.equal(releases, 3);
  assert.equal(table.children.length, 0);
});

for (const game of ['SnookerRoyal', 'PoolRoyale']) {
  test(game + ' runs the actual impact callback once even when animation and fallback both arrive', () => {
    const source = readFileSync(new URL('../webapp/src/pages/Games/' + game + '.jsx', import.meta.url), 'utf8');
    const snooker = game === 'SnookerRoyal';
    const name = snooker ? 'applyCueBallImpact' : 'applyShotAtImpact';
    const first = source.indexOf('const ' + name + ' =');
    const last = source.indexOf(snooker ? '\n          };' : '\n      };', first);
    assert.ok(first > 0 && last > first);
    const callback = source.slice(first, source.indexOf(';', last) + 1);
    for (const power of [0.71, 0.72, 1]) {
      const parent = new THREE.Group();
      const dust = createBilliardCueDust(parent, radius);
      let hits = 0, calls = 0;
      const cue = { vel: new THREE.Vector2(), spin: new THREE.Vector2(), omega: new THREE.Vector3() };
      const scope = {
        THREE, performance, cue, resolvePoolRoyalCueStrike,
        clampedPower: power, aimDir: aim, physicsSpin: { x: 0.1, y: 0.35 },
        base: aim, BALL_R: radius, LIVE_CUE_FORWARD_DURATION_MS: 80, clearedShot: { tip },
        humanShotCamera: { markImpact() {} }, replayPlaybackRef: {}, selectPoolRoyaleImpactView: () => null,
        shotRecording: null, shotPrediction: null, shotImpactApplied: false, shotImpactFallbackTimer: null,
        isOpponentShot: true, powerImpactHoldRef: {}, resetSpinRef: {}, cueLiftRef: { current: {} },
        playCueHit() { hits++; },
        spawnCueImpactDust(...args) { calls++; dust.spawn(...args); }
      };
      const apply = vm.runInNewContext(callback + '\n' + name, scope);
      const payload = { tip, base: aim, aimDir: aim, physicsSpin: scope.physicsSpin, clampedPower: power };
      apply(payload);
      apply(payload);
      assert.equal(hits, 1);
      assert.equal(calls, 1);
      assert.equal(parent.children.length, power >= 0.72 ? 1 : 0);
      const strike = resolvePoolRoyalCueStrike({ direction: aim, spin: scope.physicsSpin, speed: 1, radius });
      assert.deepEqual(cue.vel.toArray(), [strike.velocity.x, strike.velocity.y]);
      assert.deepEqual(cue.omega.toArray(), [strike.omega.x, strike.omega.y, strike.omega.z]);
      dust.dispose();
    }
  });
}

test('Pool and Snooker differ in nap, share linear sources per game and have seamless outward normals', () => {
  const materials = [false, false, true, true].map((snooker, i) => {
    const material = new THREE.MeshStandardMaterial({ color: 0x117582 });
    applyRoyalYarn(material, snooker, i === 3 ? 16 : 1);
    assert.equal(material.color.getHex(), 0x117582);
    return material;
  });
  assert.notEqual(materials[0].normalMap.source, materials[2].normalMap.source);
  for (const first of [0, 2]) {
    const { normalMap, roughnessMap } = materials[first];
    const other = materials[first + 1];
    assert.equal(normalMap.source, other.normalMap.source);
    assert.equal(roughnessMap.source, other.roughnessMap.source);
    assert.equal(normalMap.repeat.x, other.normalMap.repeat.x * (first === 0 ? 1 : 16));
    assert.equal(normalMap.colorSpace, THREE.NoColorSpace);
    assert.equal(roughnessMap.colorSpace, THREE.NoColorSpace);
    const { data, width: n } = normalMap.image;
    const rough = roughnessMap.image.data;
    const r = (x, y) => rough[2 * (((y + n) % n) * n + (x + n) % n) + 1];
    let aligned = 0, eligible = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n);
      assert.ok(data[i + 2] > 220);
      assert.ok(r(x, y) >= 218 && r(x, y) <= 250);
      for (const [k, slope] of [[0, r(x+1,y)-r(x-1,y)], [1, r(x,y+1)-r(x,y-1)]]) {
        if (Math.abs(slope) < 2) continue;
        eligible++;
        if (slope * (data[i + k] - 127.5) > 0) aligned++;
      }
    }
    assert.ok(eligible > n * n && aligned === eligible);
  }
});
