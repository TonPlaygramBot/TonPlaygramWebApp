import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beginSwipe,
  sampleSwipe,
  readSwipe,
  swipeShot,
  screenAim,
  TAP_POWER
} from '../shared/tennis/swipe.js';
import {
  createMatch,
  neutralInput,
  setInput,
  advance,
  shotPlan,
  stepMatch,
  side
} from '../shared/tennis/engine.js';
import { groundTime } from '../shared/tennis/court.js';
import { advanceBall } from '../shared/tennis/physics.js';

function swipe(duration, width = 390, samples = 12, delay = 0) {
  const gesture = beginSwipe(width * 0.2, width, 0, width);
  if (delay) sampleSwipe(gesture, width * 0.2, width, delay);
  for (let i = 1; i <= samples; i++)
    sampleSwipe(
      gesture,
      width * (0.2 + (0.45 * i) / samples),
      width,
      delay + (duration * i) / samples
    );
  return gesture;
}

test('same-distance fast swipes are stronger; holding still never charges', () => {
  const slow = readSwipe(swipe(750)).power,
    medium = readSwipe(swipe(240)).power,
    fast = readSwipe(swipe(80)).power;
  assert.ok(slow < medium && medium < fast);
  assert.equal(fast, 1);
  const hold = beginSwipe(100, 400, 0, 390);
  sampleSwipe(hold, 100, 400, 4000);
  assert.equal(readSwipe(hold).power, TAP_POWER);
  assert.equal(readSwipe(swipe(80), 1000).power, TAP_POWER);
  assert.ok(readSwipe(swipe(80, 390, 12, 3000)).power > 0.85);
});

test('phone width and pointer event frequency do not alter equivalent swipe power', () => {
  const baseline = readSwipe(swipe(240)).power;
  for (const width of [320, 390, 480, 768])
    for (const frequency of [2, 4, 12, 60])
      assert.ok(
        Math.abs(readSwipe(swipe(240, width, frequency)).power - baseline) <
          1e-8
      );
});

test('jitter, duplicate timestamps, and out-of-order input stay finite and bounded', () => {
  const gesture = beginSwipe(200, 400, 0, 390);
  sampleSwipe(gesture, 201, 401, 4);
  assert.equal(readSwipe(gesture).power, TAP_POWER);
  sampleSwipe(gesture, 300, 400, 4);
  sampleSwipe(gesture, 900, 400, 2);
  sampleSwipe(gesture, NaN, Infinity, 10);
  assert.ok(Number.isFinite(readSwipe(gesture).power));
  assert.ok(readSwipe(gesture).power <= 1);
});

test('release jitter and a pause can soften a placed stroke without resetting its aim', () => {
  const gesture = beginSwipe(200, 400, 0, 390);
  sampleSwipe(gesture, 201, 401, 10);
  assert.equal(readSwipe(gesture).dx, 0);
  assert.equal(readSwipe(gesture).dy, 0);
  sampleSwipe(gesture, 260, 300, 90);
  const stroke = readSwipe(gesture);
  assert.ok(stroke.power > TAP_POWER);
  sampleSwipe(gesture, 261, 301, 290);
  const released = readSwipe(gesture);
  assert.equal(released.power, TAP_POWER);
  assert.ok(stroke.dx * released.dx + stroke.dy * released.dy > 0.999);
});

test('up/down strokes and left/right aiming follow the screen for both seats', () => {
  const up = beginSwipe(200, 450, 0, 390);
  sampleSwipe(up, 200, 300, 80);
  assert.equal(swipeShot(up), 'topspin');
  const lob = beginSwipe(200, 450, 0, 390);
  sampleSwipe(lob, 200, 300, 600);
  assert.equal(swipeShot(lob), 'lob');
  const down = beginSwipe(200, 300, 0, 390);
  sampleSwipe(down, 200, 390, 150);
  assert.equal(swipeShot(down), 'slice');
  for (const seat of [0, 1]) {
    assert.ok(screenAim(0.1, seat) * side(seat) < 0);
    assert.ok(screenAim(0.9, seat) * side(seat) > 0);
    assert.equal(Math.abs(screenAim(0.5, seat)), 0);
  }
});

function hit(power, shot, seat = 0, serve = false, aimInput = {}) {
  const state = createMatch({ ai: false, seed: 423 });
  if (serve && seat === 1) {
    state.score.server = 1;
    state.players[1].x = -1.8;
    state.players[1].z = -12.4;
  }
  if (!serve) {
    state.phase = 'rally';
    state.time = 2;
    state.players[seat].x = 0;
    state.players[seat].z = side(seat) * 9;
    Object.assign(state.ball, {
      x: 0,
      y: 1.2,
      z: side(seat) * 9,
      vx: 0,
      vy: 0,
      vz: side(seat) * 5,
      serve: false,
      bounces: 1,
      last: 1 - seat
    });
  }
  setInput(state, seat, {
    ...neutralInput(),
    assist: false,
    swing: 1,
    power,
    shot,
    ...aimInput
  });
  for (
    let i = 0;
    i < 120 &&
    !state.events.some((e) => e.type === 'hit' || e.type === 'serve');
    i++
  )
    advance(state, 1 / 120);
  assert.ok(state.events.some((e) => e.type === 'hit' || e.type === 'serve'));
  return state;
}

function firstBounce(state) {
  let impact;
  for (let i = 0; i < 600 && !impact; i++) {
    advanceBall(state.ball, 1 / 120, state.config.surface, {
      bounce: (point) => {
        impact = point;
        return false;
      }
    });
  }
  assert.ok(impact, 'the shot bounces within five seconds');
  return impact;
}

// Mirror a live rally around the net so both players start the same distance
// from contact. Launch through the real swing path, including aim and spin.
function rallyShot(seat, x, z, input) {
  const s = createMatch({ ai: false });
  s.phase = 'rally';
  s.time = 1;
  const sign = side(seat);
  const contact = { x: x * sign, z: z * sign };
  Object.assign(s.players[seat], { x: contact.x, z: Math.max(1.8, z) * sign });
  Object.assign(s.players[1 - seat], { x: -1.08 * sign, z: -10.6 * sign });
  Object.assign(s.ball, contact, {
    y: 1.2,
    last: 1 - seat,
    serve: false,
    bounces: 1
  });
  setInput(s, seat, { ...neutralInput(), ...input, swing: 1 });
  stepMatch(s);
  assert.equal(s.ball.last, seat);
  return s;
}

test('one early return survives the approach of reachable drives, topspin and slices', () => {
  const misses = { flat: 0, topspin: 0, slice: 0 };
  for (const shot of Object.keys(misses))
    for (const power of [0.1, 0.3, 0.55, 0.7, 1])
      for (const x of [-3.4, -1, 1, 3.4])
        for (const z of [4, 7, 10, 12])
          for (const aim of [-1, -0.7, 0, 0.7, 1]) {
            const seat = z < 8 ? 0 : 1;
            const s = rallyShot(seat, x, z, {
              shot,
              power,
              aim: aim * side(seat)
            });
            setInput(s, 1 - seat, {
              ...neutralInput(),
              swing: 1,
              shot: 'slice'
            });
            for (
              let i = 0;
              i < 360 && s.phase === 'rally' && s.ball.last === seat;
              i++
            )
              stepMatch(s);
            if (s.ball.last === seat) misses[shot]++;
            else assert.equal(s.events.at(-1).label, 'slice');
          }
  assert.deepEqual(misses, { flat: 0, topspin: 0, slice: 0 });
});

test('a queued return still needs a player in reach and cannot carry into the next point', () => {
  for (const seat of [0, 1]) {
    const s = rallyShot(seat, 3.4, 12, { shot: 'slice', power: 0.1 });
    const receiver = s.players[1 - seat];
    receiver.x = receiver.targetX = 5.2 * side(seat);
    receiver.z = receiver.targetZ = -13.3 * side(seat);
    setInput(s, 1 - seat, { ...neutralInput(), assist: false, swing: 1 });
    for (let i = 0; i < 600 && s.phase === 'rally'; i++) stepMatch(s);
    assert.equal(s.lastPoint, seat);
    assert.equal(s.players[1 - seat].queuedInput, null);
    assert.equal(s.events.filter((e) => e.type === 'hit').length, 1);
  }
});

// Find the angle for a shallow landing using the engine's maximum travel
// distance at this power, then play that direction as a normal stroke.
function shallowSwipe(seat, x, z, beyondNet, depth) {
  const sign = side(seat);
  const origin = { x: x * sign, z: z * sign };
  const input = {
    ...neutralInput(),
    power: 0.1,
    depth,
    direction: { x: -sign, z: -0.01 * sign }
  };
  const { length } = shotPlan(
    createMatch({ ai: false }),
    seat,
    input,
    false,
    origin
  );
  const dz = z + beyondNet;
  const direction = {
    x: -Math.sqrt(length ** 2 - dz ** 2) * sign,
    z: -dz * sign
  };
  return rallyShot(seat, x, z, { ...input, direction });
}

test('a wide swipe landing just beyond the net cannot stall play with an extreme arc', () => {
  for (const seat of [0, 1]) {
    const s = shallowSwipe(seat, 3.6, 12, 0.001);
    const flight = groundTime(s.ball);
    assert.ok(
      Math.abs(s.ball.z + s.ball.vz * flight + side(seat) * 0.001) < 1e-8
    );
    assert.ok(flight < 2, 'no automatic lift outside the net posts');
    for (let i = 0; i < 400 && s.phase === 'rally'; i++) stepMatch(s);
    assert.equal(s.lastPoint, 1 - seat);
    assert.equal(s.pointCount, 1);
    assert.match(s.message, /^Out/);
  }
});

test('a low volley just inside the post can still hit the net when clearance needs an extreme arc', () => {
  for (const seat of [0, 1]) {
    const s = shallowSwipe(seat, 0, 0.71, 0.008, 0);
    assert.ok(groundTime(s.ball) <= 3.001);
    for (let i = 0; i < 400 && s.phase === 'rally'; i++) stepMatch(s);
    assert.equal(s.lastPoint, 1 - seat);
    assert.match(s.message, /^Net/);
  }
});

test('a forward swipe reaches the selected depth at each in-court angle on either end', () => {
  for (const seat of [0, 1]) {
    for (const slope of [-0.19, 0, 0.19]) {
      const power = 0.81;
      const s = hit(power, 'flat', seat, false, {
        direction: { x: slope, z: -side(seat) }
      });
      const contact = { x: s.ball.x, z: s.ball.z };
      const impact = firstBounce(s);
      const depth = 1.8 + power * 8.4;
      assert.ok(Math.abs(impact.z + side(seat) * depth) < 1e-8);
      const aimedX = contact.x + slope * Math.abs(impact.z - contact.z);
      assert.ok(Math.abs(impact.x - aimedX) < 1e-8);
    }
  }
});

test('a queued tap lands at the selected service or rally target for either seat', () => {
  for (const seat of [0, 1]) {
    for (const serve of [true, false]) {
      const placement = {
        x: -side(seat) * 2.4,
        z: -side(seat) * (serve ? 4.8 : 8.3)
      };
      const s = hit(TAP_POWER, 'flat', seat, serve, { placement });
      const impact = firstBounce(s);
      assert.ok(Math.abs(impact.x - placement.x) < 1e-8);
      assert.ok(Math.abs(impact.z - placement.z) < 1e-8);
    }
  }
});

test('faster swipes increase actual ball pace for every stroke and both serving seats', () => {
  for (const seat of [0, 1])
    for (const shot of ['flat', 'topspin', 'slice', 'lob', 'serve']) {
      const slow = hit(
        0.2,
        shot === 'serve' ? 'flat' : shot,
        seat,
        shot === 'serve'
      );
      const fast = hit(
        1,
        shot === 'serve' ? 'flat' : shot,
        seat,
        shot === 'serve'
      );
      assert.ok(
        Math.hypot(fast.ball.vx, fast.ball.vz) >
          Math.hypot(slow.ball.vx, slow.ball.vz) * 1.1,
        `${shot}: faster horizontal ball pace`
      );
      for (const state of [slow, fast]) {
        for (
          let i = 0;
          i < 360 && state.ball.bounces === 0 && state.phase === 'rally';
          i++
        )
          advance(state, 1 / 120);
        assert.ok(
          state.events.some((e) => e.type === 'bounce'),
          `${shot}: legal first bounce`
        );
        assert.equal(state.fault, 0);
      }
    }
});
