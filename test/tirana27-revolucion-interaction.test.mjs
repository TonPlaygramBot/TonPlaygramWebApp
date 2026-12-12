import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseTime } from '../webapp/src/games/tiranastreets-november/revolucion/artActions.mjs';
import {
  ballRadius, circleRadius, createInteraction, stepInteraction
} from '../webapp/src/games/tiranastreets-november/revolucion/interaction.mjs';
import { createTrucks } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

function setup(yaw = 0) {
  const state = createInteraction();
  const frame = {
    player: { x: 0, z: 0, vx: 0, vz: 0 }, yaw,
    agents: [], stage: 0, trucks: createTrucks(0)
  };
  const tick = (use = false, dt = 1/60) => stepInteraction(state, frame, use, dt);
  return { state, frame, tick };
}

test('Turi can pick up, equip, hold and pass one ball on the rig clock in either orientation', () => {
  for (const yaw of [0, Math.PI]) {
    const { state, frame, tick } = setup(yaw);
    const { ball, pad } = state;
    const near = { ...pad, morale: 75, resolve: 97, tension: 10 };
    const far = { ...near, z: -50 };
    frame.agents.push(near, far);
    assert.equal(tick(true), 'pickup');
    assert.equal(state.prompt, 'Equip');
    assert.equal(state.carried, true);
    tick(true);
    assert.equal(state.prompt, 'Pass');
    for (let i = 0; i < 180; i++) tick();
    assert.equal(state.phase, 'equipped');
    assert.ok(state.poseAge < releaseTime);
    tick(true);
    assert.equal(state.phase, 'passing');
    const frozen = structuredClone(state);
    tick(true, 0);
    assert.deepEqual(state, frozen);
    const cues = [];
    for (let i = 0; i < 110; i++) {
      const cue = tick(true);
      if (cue === 'toss') assert.ok(state.poseAge >= releaseTime);
      if (cue) cues.push(cue);
      assert.ok(ball.y >= ballRadius);
    }
    assert.deepEqual(cues, ['toss', 'encore']);
    assert.equal(state.carried, false);
    assert.equal(state.score, 1);
    assert.ok(Math.hypot(ball.x - pad.x, ball.z - pad.z) <= circleRadius);
    assert.deepEqual(near, { ...pad, morale: 87, resolve: 100, tension: 0 });
    assert.equal(far.morale, 75);
    for (let i = 0; i < 120; i++) tick();
    assert.equal(state.phase, 'loose');
    assert.equal(state.ball, ball);
    assert.notEqual(pad.z, near.z);
    assert.equal(state.prompt, 'Pick up');
    tick(true);
    tick(true);
    assert.equal(state.ready, false);
    assert.equal(state.prompt, '');
    tick(true);
    assert.equal(state.phase, 'equipped');
    frame.player.z = pad.z + 4;
    tick();
    assert.equal(state.prompt, 'Pass');
  }
});

test('a missed pass rebounds on paving and comes back without scoring', () => {
  const { frame, state, tick } = setup();
  frame.player.x = -7;
  tick(true);
  assert.equal(state.phase, 'loose');
  assert.equal(state.prompt, '');
  frame.player.x = 0;
  tick(true);
  tick(true);
  tick(true);
  // A cross-street sprint carries the ball wide of the chalk circle.
  frame.player.vx = -7.6;
  let rebound = false;
  for (let i = 0; i < 240; i++) {
    if (i === 30) frame.player.vx = 0;
    frame.player.x += frame.player.vx / 60;
    tick();
    if (state.ball.y === ballRadius && state.ball.vy > 0) rebound = true;
  }
  assert.ok(rebound);
  assert.equal(state.score, 0);
  assert.equal(state.prompt, 'Pick up');
});

test('the soft ball rebounds from occupied lanes and responds to crowd contact', () => {
  const { frame, state, tick } = setup();
  state.phase = 'air';
  const b = state.ball;
  const truck = frame.trucks[1];
  Object.assign(b, { x: 6, y: 1, z: truck.z, vx: 6 });
  tick();
  assert.ok(b.vx < 0 && b.x < 6.1);
  truck.state = 'refill';
  b.vx = 6;
  tick();
  assert.ok(b.vx > 0 && b.x > 6.1);
  Object.assign(b, { x: 1, y: 1, z: -12, vx: 3, vy: -1 });
  state.age = .5;
  frame.agents.push({ x: 1, z: -12 });
  const untouched = structuredClone(frame.agents);
  tick();
  assert.ok(b.vx < 3 && b.vy > 0);
  assert.deepEqual(frame.agents, untouched);
});

test('a pass can be resumed deterministically from a snapshot at any point', () => {
  const { state, frame, tick } = setup();
  for (let i = 0; i < 38; i++) tick(i < 3);
  const snapshot = structuredClone(state);
  for (let i = 0; i < 180; i++) {
    tick();
    stepInteraction(snapshot, frame, false, 1/60);
    assert.deepEqual(snapshot, state);
  }
  assert.equal(snapshot.score, 1);
});

test('the street props reuse and release all textures, materials and shared geometry', async t => {
  const { createInteractionProps } = await import('../webapp/src/games/tiranastreets-november/revolucion/interactionProps.ts');
  // The test needs Three's resource lifecycle, but no GPU or browser fonts.
  const context = {
    arc() {}, beginPath() {}, fill() {}, stroke() {}, fillRect() {}, fillText() {},
    translate() {}, moveTo() {}, lineTo() {}, scale() {}, setLineDash() {},
    createRadialGradient: () => ({ addColorStop() {} })
  };
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  });
  const { group, update, dispose } = createInteractionProps();
  const resources = new Map();
  for (const mesh of group.children) {
    for (const item of [mesh.geometry, mesh.material, mesh.material.map]) {
      if (!item || resources.has(item)) continue;
      resources.set(item, 0);
      item.addEventListener('dispose', () => resources.set(item, resources.get(item) + 1));
    }
  }
  const { frame, state, tick } = setup();
  const ball = group.children.find(mesh => mesh.geometry.type === 'SphereGeometry');
  const palm = ball.position.clone().set(.23, 1.1, -.31);
  const transforms = [];
  for (let i = 0; i < 240; i++) {
    tick(i < 3);
    if (state.phase === 'equipped') {
      frame.first = false;
      update(state, frame, true, palm);
      assert.ok(ball.position.distanceTo(palm) < ballRadius);
      assert.equal(ball.rotation.y, 0);
    }
    frame.first = true;
    update(state, frame, true, palm);
    if (state.phase === 'loose') transforms.push(ball.rotation.toArray());
    if (state.phase === 'equipped') assert.ok(ball.position.z < frame.player.z - 1);
    for (const mesh of group.children) {
      assert.ok(resources.has(mesh.geometry) && resources.has(mesh.material));
      assert.ok(mesh.position.toArray().every(Number.isFinite));
    }
  }
  assert.ok(transforms.length > 1);
  for (const pose of transforms) assert.deepEqual(pose, transforms[0]);
  dispose();
  assert.equal(group.children.length, 0);
  assert.ok(resources.size > 0);
  for (const count of resources.values()) assert.equal(count, 1);
});

test('offscreen directions use the view and returning trucks do not hide pickups', () => {
  const { state, frame, tick } = setup();
  const truck = frame.trucks[1];
  Object.assign(state.ball, { x: 8, z: truck.z });
  frame.player.z = truck.z;
  truck.state = 'refill';
  tick();
  assert.equal(state.ball.x, 8);
  assert.ok(state.hint.includes('→'));
  frame.cameraYaw = Math.PI;
  truck.state = 'returning';
  tick();
  assert.ok(state.ball.x < 7);
  assert.ok(state.hint.includes('←'));
});

test('passes score once and grant relief in both live modes at every available crowd size', async () => {
  const { begin, step } = await import('../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs');
  const { crowdSizes, preset } = await import('../webapp/src/games/tiranastreets-november/revolucion/session.mjs');
  for (const mode of ['free','sandbox']) for (const count of crowdSizes) {
    const march = begin(0, false, { ...preset(mode), count });
    const session = march.session;
    march.resolve = 44;
    const idle = { x: 0, y: 0, action: false, sprint: false, use: false };
    let rewards = 0;
    for (let i = 0; i < 210; i++) {
      const previous = march.resolve, tension = session.tension;
      idle.use = i === 30 || i === 55 || i === 80;
      step(march, idle, 1/60);
      for (const cue of march.events) {
        if (cue !== 'encore') continue;
        rewards++;
        assert.ok(march.resolve - previous >= 15 && march.resolve - previous < 15.1);
        assert.ok(tension - session.tension > 11.5);
      }
      march.events.length = 0;
    }
    assert.equal(rewards, 1);
    assert.equal(session.crowd.agents.length, count);
    assert.equal(session.item.score, 1);
    assert.equal(session.relief, 1);
    assert.equal(march.prints, 0);
  }
});
