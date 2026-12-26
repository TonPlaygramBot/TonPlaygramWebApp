import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { AIR_HOCKEY_DIMENSIONS, SOURCE_FIELD } from '../webapp/src/components/airHockey/model.ts';
import { createLocalPlayClock } from '../webapp/src/components/airHockey/localPlayClock.mjs';
import { createMalletMotion, resolveAirHockeyRails } from '../webapp/src/components/airHockey/collisions.ts';

// Run the game's actual input handlers, opponent and fixed-step loop with
// Three.js transforms. Stop on the first goal instead of scheduling a restart.
const source = readFileSync(new URL('../webapp/src/components/AirHockey3D.jsx', import.meta.url), 'utf8');
function part(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
}
const body = [
  part('const AIR_HOCKEY_FIXED_STEP_SECONDS', 'const AIR_HOCKEY_VARIANT'),
  part('const TABLE_SCALE =', 'const camera = new THREE.PerspectiveCamera'),
  part('const S = {', 'const ray ='),
  part('let announcedDrag =', 'const SPEED_BOOST ='),
  part('const SPEED_BOOST =', 'const drag ='),
  'reset();',
  'function step(count) { physicsAccumulatorRef.current += count * AIR_HOCKEY_FIXED_STEP_SECONDS;',
  part('if (online && seatIndex === 0 && onlineSyncRef.current.remoteInput)', 'relay?.publishHost'),
  '}',
  'return { S, MAX_SPEED, PLAYFIELD, PUCK_RADIUS, MALLET_RADIUS, step, onMove, reset, playerMotion, opponentMotion };'
].join('\n');

function game(online = true) {
  let hits = 0, goal = null;
  const state = {
    THREE, AIR_HOCKEY_DIMENSIONS, SOURCE_FIELD, createMalletMotion, resolveAirHockeyRails, createLocalPlayClock,
    online, seatIndex: 0, modelLoaded: true, relay: null,
    you: new THREE.Group(), aiMallet: new THREE.Group(), puck: new THREE.Group(),
    scoreRef: { current: { left: 0, right: 0 } }, malletDimensionsRef: {},
    physicsAccumulatorRef: { current: 0 }, lastTouchRef: {}, restartTimeoutRef: {},
    gameOverRef: { current: false }, onlineSyncRef: { current: {} },
    primeAudio() {}, setHasMovedMallet() {}, playWhistle() {}, playHit() { hits++; },
    isLowerHalfTouch: () => true, touchToXZ: (x, z) => ({ x, z }),
    clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
    recordGoal(north) { goal = north ? 'north' : 'south'; return true; }
  };
  const runtime = new Function(...Object.keys(state), body)(...Object.values(state));
  return {
    ...state, ...runtime,
    get hits() { return hits; },
    get goal() { return goal; },
    move(clientX, clientY) { runtime.onMove({ clientX, clientY }); }
  };
}

test('a single sparse drag crosses the puck at all 264 offsets, mirrored on both seats', () => {
  for (const sign of [-1, 1])
    for (const z of [10, 20, 30, 40])
      for (let offset = -4; offset <= 4; offset += 0.25) {
        const paths = [];
        for (const seat of [1, -1]) {
          const g = game();
          g.S.vel.set(0, 0, 0);
          g.puck.position.set(0, 0, seat * z);
          const motion = seat === 1 ? g.playerMotion : g.opponentMotion;
          motion.reset(seat * sign * 17, seat * (z + offset));
          if (seat === 1) g.move(-sign * 17, z + offset);
          else g.onlineSyncRef.current.remoteInput = { x: sign * 17, z: -z - offset };
          for (let i = 0; i < 16; i++) {
            g.step(1);
            assert.ok(g.S.vel.length() <= g.MAX_SPEED + 1e-10);
          }
          assert.equal(g.hits, 1, 'one impact per continuous push');
          assert.equal(g.lastTouchRef.current, seat === 1 ? 'player' : 'ai');
          assert.ok(g.S.vel.x * seat * sign < 0);
          paths.push([g.puck.position.x, g.puck.position.z, g.S.vel.x, g.S.vel.z]);
        }
        for (const [i, value] of paths[0].entries())
          assert.ok(Math.abs(value + paths[1][i]) < 1e-8);
      }
});

test('a resting mallet reflects the normal, retains the tangent and never accelerates a departing puck', () => {
  const g = game();
  g.playerMotion.reset(0, 20);
  const puck = { x: 0, z: 15 }, velocity = { x: 0.4, z: 1 };
  assert.equal(g.playerMotion.strike(puck, velocity), true);
  assert.deepEqual(velocity, { x: 0.4, z: -1 });
  puck.z = 15;
  assert.equal(g.playerMotion.strike(puck, velocity), false);
  assert.deepEqual(velocity, { x: 0.4, z: -1 });
  puck.z = 20;
  g.playerMotion.strike(puck, velocity);
  assert.ok(Math.abs(Math.hypot(puck.x, puck.z - 20) - g.MALLET_RADIUS - g.PUCK_RADIUS) < 1e-8);
});

test('pinning at a solid rail settles without repeated sounds, but a push into the goal scores', () => {
  const g = game();
  g.S.vel.set(0, 0, 0);
  g.playerMotion.reset(5, 20);
  g.puck.position.set(15, 0, 20);
  g.move(23, 20);
  for (let i = 0; i < 120; i++) g.step(1);
  assert.equal(g.goal, null);
  assert.ok(g.hits <= 2);
  assert.equal(g.puck.position.x, g.PLAYFIELD.w / 2 - g.PUCK_RADIUS);
  assert.equal(g.S.vel.x, 0);
  g.reset(false, false);
  g.playerMotion.reset(0, 30);
  g.puck.position.set(0, 0, 40);
  g.move(0, 50);
  for (let i = 0; i < 60 && !g.goal; i++) g.step(1);
  assert.equal(g.goal, 'south');
});

test('an idle centred defender no longer traps straight serves in endless rallies', () => {
  for (const top of [false, true])
    for (const score of [0, 1])
      for (const steps of [1, 2, 4]) {
        const g = game(false);
        g.scoreRef.current.left = score;
        g.reset(top);
        for (let i = 0; i < 600 && !g.goal; i += steps) g.step(steps);
        assert.equal(g.goal, 'south');
        assert.equal(Math.sign(g.puck.position.x), score ? 1 : -1);
      }
});

test('a trapped corner gets a fresh serve without a score or a countdown during goal celebrations', () => {
  for (const end of [-1, 1]) {
    const g = game();
    const x = g.PLAYFIELD.w / 2 - g.PUCK_RADIUS;
    const z = g.PLAYFIELD.h / 2 - g.PUCK_RADIUS;
    g.puck.position.set(x, 0, end * z);
    g.S.vel.set(0, 0, 0);
    g.restartTimeoutRef.current = 1;
    for (let i = 0; i < 360; i++) g.step(1);
    g.restartTimeoutRef.current = null;
    for (let i = 0; i < 290; i++) g.step(1);
    assert.equal(g.puck.position.x, x);
    for (let i = 0; i < 15; i++) g.step(1);
    assert.equal(g.puck.position.x, 0);
    assert.ok(g.S.vel.z * end < 0);
    assert.equal(g.goal, null);
    assert.deepEqual(g.scoreRef.current, { left: 0, right: 0 });
  }
});
