import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { neutralInput } from '../shared/tabletennis/engine.js';

const packed = await build({
  entryPoints: ['webapp/src/games/tabletennis/returnLab.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm'
});
const { ReturnLab, FEEDS, RADIUS } = await import(
  'data:text/javascript;base64,' +
    Buffer.from(packed.outputFiles[0].contents).toString('base64')
);

function play(lab, target, fps = 60) {
  const input = { ...neutralInput(), power: 0.1 };
  const played = new Set(),
    events = new Map();
  let elapsed = 0;
  while (!lab.menu && elapsed < 60) {
    if (lab.stage === 'incoming' && !played.has(lab.index)) {
      played.add(lab.index);
      const selected = target(lab.index);
      if (selected) {
        input.target = selected;
        input.swing++;
      }
    }
    lab.advance(1 / fps, input);
    elapsed += 1 / fps;
    for (const event of lab.state.events) events.set(event.id, event);
  }
  assert.equal(lab.stage, 'complete');
  return { elapsed, events: [...events.values()] };
}

test('all eight real feeds use the requested spin, alternate lanes and bounce before contact', () => {
  const lab = new ReturnLab();
  lab.start('match');
  const { events } = play(lab, (i) => FEEDS[i].ring);
  assert.equal(lab.total, 24);
  assert.deepEqual(
    events.map((e) => e.id),
    events.map((_, i) => i + 1)
  );
  for (let i = 0; i < 8; i++) {
    const rally = events.slice(i * 5, i * 5 + 5);
    assert.deepEqual(
      rally.map((e) => [e.type, e.seat]),
      [
        ['hit', 1],
        ['bounce', 0],
        ['hit', 0],
        ['bounce', 1],
        ['point', 0]
      ]
    );
    assert.equal(rally[0].label, FEEDS[i].shot);
    const { bounce } = lab.attempts[i];
    assert.ok(Math.abs(bounce.x - FEEDS[i].ring.x) < 1e-5);
    assert.ok(Math.abs(bounce.z - FEEDS[i].ring.z) < 1e-5);
  }
});

test('changing frame rate or slowing the drill preserves shot physics and grading', () => {
  const baseline = new ReturnLab();
  baseline.start('match');
  const route = (i) => ({ x: 0, z: FEEDS[i].ring.z });
  const { elapsed } = play(baseline, route);
  assert.equal(baseline.total, 8);
  for (const pace of ['match', 'guided']) {
    for (const hz of [10, 30, 120]) {
      const lab = new ReturnLab();
      lab.start(pace);
      const next = play(lab, route, hz);
      assert.deepEqual(lab.attempts, baseline.attempts);
      if (pace === 'guided') assert.ok(next.elapsed > elapsed);
    }
  }
});

test('retries select only off-target returns and misses, then full rounds reset cleanly', () => {
  const lab = new ReturnLab();
  lab.start('guided');
  play(lab, (i) =>
    i === 4 ? null : i === 2 ? { x: 0, z: -0.7 } : FEEDS[i].ring
  );
  assert.equal(lab.total, 19);
  assert.equal(lab.attempts[4].bounce, null);
  assert.deepEqual(lab.misses, [2, 4]);
  lab.start('guided', true);
  assert.deepEqual(lab.order, [2, 4]);
  assert.equal(lab.total, 0);
  play(lab, (i) => FEEDS[i].ring);
  assert.equal(lab.total, 6);
  assert.equal(lab.misses.length, 0);
  lab.start('match');
  assert.equal(lab.order.length, 8);
  assert.equal(lab.index, 0);
  assert.equal(lab.attempts.length, 0);
});

test('no automatic hits, pre-launch taps, repeated point credit or wall time while in menus', () => {
  const lab = new ReturnLab();
  const input = {
    ...neutralInput(),
    swing: 7,
    target: FEEDS[0].ring,
    autoHit: true
  };
  lab.advance(15, input);
  assert.equal(lab.state.time, 0);
  lab.start('match');
  for (let i = 0; i < 300; i++) lab.advance(0.25, input);
  assert.equal(lab.stage, 'complete');
  assert.equal(lab.total, 0);
  assert.equal(lab.attempts.length, 8);
  assert.ok(lab.attempts.every((a) => a.bounce === null));
  const time = lab.state.time;
  lab.advance(0.25, input);
  assert.equal(lab.state.time, time);
});

test('only the first legal landing counts and outside-ring bounces get placement feedback', () => {
  const lab = new ReturnLab();
  lab.start('match');
  play(lab, (i) => {
    const ring = FEEDS[i].ring;
    return { x: ring.x + (i % 2 ? RADIUS + 0.01 : RADIUS - 0.01), z: ring.z };
  });
  assert.deepEqual(
    lab.attempts.map((a) => a.score),
    [3, 1, 3, 1, 3, 1, 3, 1]
  );
  assert.match(lab.attempts[1].feedback, /aim left/);
});
