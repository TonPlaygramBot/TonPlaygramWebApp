import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance,
  canQueueSwing,
  createMatch,
  neutralInput,
  setInput,
  side,
  stampSwing
} from '../shared/tabletennis/engine.js';

function until(state, done, step = 1 / 240) {
  const end = state.time + 4;
  while (!done() && state.time < end) advance(state, step);
  assert.ok(done(), JSON.stringify({ phase: state.phase, message: state.message }));
}
function toss(firstServer = 0, swapped = false, power = 0.1) {
  const s = createMatch({ ai: false, firstServer });
  s.endsSwapped = s.score.endsSwapped = swapped;
  s.ball.z = side(firstServer, s) * 1.58;
  s.players.forEach((p, i) => {
    p.z = side(i, s) * 1.7;
    s.inputs[i].autoHit = false;
  });
  assert.equal(canQueueSwing(s, firstServer), true);
  assert.equal(canQueueSwing(s, 1 - firstServer), false);
  setInput(s, firstServer, { power, swing: 1 });
  advance(s, 1 / 240);
  assert.equal(s.phase, 'toss');
  return s;
}
function queue(s, seat, overrides = {}) {
  const input = { ...neutralInput(), autoHit: false, ...overrides };
  stampSwing(s, seat, input);
  setInput(s, seat, input);
  return input;
}

test('one manual return survives slow serves, only strikes after both bounces at both ends', () => {
  for (const first of [0, 1])
    for (const swapped of [false, true])
      for (const power of [0.1, 0.3, 0.5, 0.7, 1])
        for (const when of ['toss', 'launch', 'bounce']) {
          const s = toss(first, swapped, power);
          const seat = 1 - first;
          if (when === 'launch') until(s, () => s.phase === 'rally');
          if (when === 'bounce') until(s, () => s.ball.bounces === 1);
          assert.equal(canQueueSwing(s, seat), true);
          const start = s.time;
          const input = queue(s, seat, { shot: 'topspin' });
          until(s, () => s.rally === 2 || s.phase === 'point');
          if (power === 0.1 && when === 'launch') assert.ok(s.time - start > 0.9);
          assert.deepEqual(s.events.map((e) => e.type), [
            'serve', 'hit', 'bounce', 'bounce', 'hit'
          ]);
          assert.equal(s.events.at(-1).label, 'topspin');
          assert.equal(s.ball.last, seat);
          assert.equal(s.players[seat].queuedInput, null);
          assert.equal(canQueueSwing(s, seat), false);
          setInput(s, seat, input);
          assert.equal(s.players[seat].queuedInput, null);
        }
});

test('changing a return replaces it once, inputs cannot alter its spin after release', () => {
  const times = [];
  for (const fps of [15, 30, 60, 120]) {
    const s = toss();
    queue(s, 1, { shot: 'drive' });
    const replacement = queue(s, 1, { shot: 'backspin' });
    setInput(s, 1, { ...replacement, shot: 'smash' });
    assert.equal(s.players[1].queuedInput.shot, 'backspin');
    until(s, () => s.rally === 2, 1 / fps);
    assert.equal(s.ball.spin, -0.75);
    assert.equal(s.events.filter((e) => e.type === 'hit' && e.seat === 1).length, 1);
    times.push(s.players[1].swingAt);
  }
  assert.equal(new Set(times).size, 1);
});

test('a missed ball still scores, and a let cannot send the old gesture into its replay', () => {
  for (const letServe of [true, false]) {
    const s = toss();
    const stale = queue(s, 1, { assist: false, moveX: 1.12 });
    until(s, () => s.phase === 'rally');
    if (letServe) s.ball.netTouch = true;
    until(s, () => s.phase === 'point');
    assert.equal(s.players[1].queuedInput, null);
    assert.equal(s.events.at(-1).type, letServe ? 'let' : 'point');
    assert.equal(s.score.points[0], letServe ? 0 : 1);
    assert.equal(s.rally, 1);
    until(s, () => s.phase === 'serve');
    queue(s, 0);
    advance(s, 1 / 240);
    assert.equal(canQueueSwing(s, 1), true);
    setInput(s, 1, { ...stale, swing: stale.swing + 1 });
    assert.equal(s.players[1].queuedInput, null);
    queue(s, 1);
    assert.equal(s.players[1].queuedInput.swing, stale.swing + 2);
  }
});

test('a late swing on the outgoing ball cannot prime the next return', () => {
  const s = toss();
  until(s, () => s.phase === 'rally');
  queue(s, 0);
  assert.equal(s.players[0].queuedInput, null);
  queue(s, 1);
  until(s, () => s.rally === 2);
  assert.equal(s.players[0].queuedInput, null);
  until(s, () => s.phase === 'point');
  assert.equal(s.rally, 2);
  assert.equal(s.lastPoint, 1);
});
