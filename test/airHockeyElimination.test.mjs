import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createElimination,
  forfeitElimination,
  stepElimination,
  tableEdges,
  MALLET_RADIUS,
  PUCK_RADIUS
} from '../webapp/src/components/airHockey/elimination.mjs';

const counts = [2, 3, 4, 5, 6];
const tick = 1 / 120;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
function shoot(state, seat, side = 0) {
  const { nx, nz } = tableEdges(state.count)[seat];
  const depth = 1 - PUCK_RADIUS - 0.001;
  Object.assign(state.puck, {
    x: depth * nx + side * nz,
    z: depth * nz - side * nx,
    vx: nx * 2,
    vz: nz * 2
  });
  stepElimination(state, tick);
}
function waitForServe(state) {
  for (let i = 0; i < 120 && state.cooldown > 0; i++) stepElimination(state, tick);
  assert.equal(state.cooldown, 0);
  assert.ok(Math.hypot(state.puck.vx, state.puck.vz) > 0);
}

test('all table sizes share unit normals, playable gaps and one score per crossing', () => {
  for (const count of counts) {
    const edges = tableEdges(count);
    assert.equal(edges.length, count);
    assert.equal(edges[0].nz, 1);
    edges.forEach(({ nx, nz, half, goal }, i) => {
      near(Math.hypot(nx, nz), 1);
      assert.ok(goal > PUCK_RADIUS && goal < half - MALLET_RADIUS);
      const state = createElimination(count);
      shoot(state, i, goal - PUCK_RADIUS - 0.001);
      assert.equal(state.lastGoal, i);
      assert.equal(state.round, 1);
      assert.deepEqual(
        state.seats.map((s) => s.remaining),
        edges.map((_, j) => (i === j ? 2 : 3))
      );
      assert.equal(state.winner, null);
      stepElimination(state, 0.25);
      assert.deepEqual(state.puck, { x: 0, z: 0, vx: 0, vz: 0 });
      waitForServe(state);
      assert.equal(state.round, 1);
      shoot(state, i, goal - PUCK_RADIUS + 0.001);
      assert.equal(state.round, 1);
      assert.equal(state.lastImpact, 'post');
      assert.equal(state.impacts, 1);
      assert.ok(state.puck.vx * nx + state.puck.vz * nz < 0);
    });
  }
});

test('eliminated players leave a permanent solid rail, winner freezes and restart is clean', () => {
  const state = createElimination(4, 1);
  shoot(state, 2);
  waitForServe(state);
  const retired = { ...state.seats[2] };
  shoot(state, 2);
  assert.equal(state.lastImpact, 'post');
  assert.equal(state.round, 1);
  assert.equal(retired.remaining, 0);
  assert.deepEqual(state.seats[2], retired);
  shoot(state, 1);
  waitForServe(state);
  shoot(state, 3);
  assert.equal(state.winner, 0);
  assert.equal(state.round, 3);
  const frozen = JSON.stringify(state);
  stepElimination(state, 0.2, [{ x: 0.4, z: 0.5 }]);
  assert.equal(JSON.stringify(state), frozen);
  const fresh = createElimination(4, 1);
  assert.equal(fresh.round, 0);
  assert.equal(fresh.winner, null);
  assert.equal(fresh.lastGoal, null);
  assert.equal(fresh.impacts, 0);
  assert.ok(fresh.seats.every((s) => s.remaining === 1));
});

test('a forfeit seals one gate with no fake impacts, reset, lost ticks or duplicate losses', () => {
  const state = createElimination(4, 3);
  stepElimination(state, 0.061);
  const before = structuredClone(state);
  assert.equal(forfeitElimination(state, -1), false);
  assert.equal(forfeitElimination(state, '2'), false);
  assert.equal(forfeitElimination(state, 2), true);
  assert.equal(forfeitElimination(state, 2), false);
  assert.equal(state.seats[2].remaining, 0);
  assert.equal(state.seats[2].forfeited, true);
  assert.equal(state.round, 1);
  assert.equal(state.lastGoal, 2);
  assert.equal(state.lastForfeit, true);
  for (const key of ['puck', 'impacts', 'quiet', 'lastImpact', 'cooldown', 'carry', 'rally']) {
    assert.deepEqual(state[key], before[key]);
  }
  shoot(state, 2);
  assert.equal(state.round, 1);
  assert.equal(state.lastImpact, 'post');
  shoot(state, 0);
  assert.equal(state.round, 2);
  assert.equal(state.lastForfeit, false);
  const pause = state.cooldown;
  assert.equal(forfeitElimination(state, 1), true);
  assert.equal(state.cooldown, pause);
  assert.equal(forfeitElimination(state, 3), true);
  assert.equal(state.winner, 0);
  assert.equal(forfeitElimination(state, 0), false);
});

test('one human and local bots move independently and a mallet reflects contact once', () => {
  const state = createElimination(3);
  const before = structuredClone(state.seats);
  stepElimination(state, tick, [{ x: 0.34, z: 0.73 }, null]);
  assert.ok(state.seats[0].x > 0 && state.seats[0].x < 0.04);
  assert.notDeepEqual(state.seats[1], before[1]);
  assert.notDeepEqual(state.seats[2], before[2]);
  Object.assign(state.puck, {
    x: state.seats[0].x,
    z: 0.73 - MALLET_RADIUS - PUCK_RADIUS - 0.002,
    vx: 0,
    vz: 1.4
  });
  stepElimination(state, tick, state.seats);
  assert.equal(state.lastImpact, 'hit');
  assert.ok(state.puck.vz < 0);
  stepElimination(state, tick, state.seats);
  assert.equal(state.impacts, 1);
});

test('extreme drags cannot cross sectors or clip the walls, including the acute corners', () => {
  for (const count of counts) {
    const edges = tableEdges(count);
    const state = createElimination(count);
    for (const sign of [-1, 1]) {
      const targets = edges.map(({ nx, nz }, i) => ({
        x: 100 * (sign * nx + (i % 2 ? nz : -nz)),
        z: 100 * (sign * nz + (i % 2 ? -nx : nx))
      }));
      for (let frame = 0; frame < 60; frame++) {
        stepElimination(state, 1 / 60, targets);
        state.seats.forEach(({ x, z }, i) => {
          const { nx, nz, half } = edges[i];
          const depth = x * nx + z * nz;
          assert.ok(depth > 0 && depth < 1 - MALLET_RADIUS);
          assert.ok(Math.abs(x * nz - z * nx) < half - MALLET_RADIUS);
          edges.forEach((edge, j) => {
            if (i !== j) assert.ok(edge.nx * x + edge.nz * z < depth);
          });
        });
      }
    }
    if (count === 2) {
      Object.assign(state.puck, { x: 0.57, z: 0, vx: 2, vz: 0 });
      stepElimination(state, tick);
      assert.ok(state.puck.vx < 0);
    } else {
      Object.assign(state.puck, {
        x: edges[0].half * (1 - PUCK_RADIUS),
        z: 1 - PUCK_RADIUS,
        vx: 2,
        vz: 1
      });
      stepElimination(state, tick);
      for (const { nx, nz } of edges)
        assert.ok(state.puck.x * nx + state.puck.z * nz <= 1 - PUCK_RADIUS + 1e-7);
    }
  }
});

test('snapshots resume deterministically across frame rates, pauses and invalid inputs', () => {
  const run = (fps) => {
    let state = createElimination(5);
    for (let i = 0; i < 20 * fps; i++) {
      if (i === 5 * fps) state = JSON.parse(JSON.stringify(state));
      stepElimination(state, 1 / fps, [{ x: 0.2, z: 0.71 }]);
    }
    return state;
  };
  const state = run(30);
  for (const fps of [60, 120, 144]) assert.deepEqual(run(fps), state);
  const prior = structuredClone(state);
  for (const dt of [0, -1, NaN, Infinity]) stepElimination(state, dt);
  assert.deepEqual(state, prior);
  for (const count of [1, 2.5, 7]) assert.throws(() => createElimination(count), RangeError);
  assert.throws(() => createElimination(2, 0), RangeError);
});

test('bots finish every 1, 3 and 5 life format without persistent stalls', () => {
  for (const count of counts)
    for (const lives of [1, 3, 5]) {
      const state = createElimination(count, lives);
      for (let i = 0; i < 4 * 480 && state.winner === null; i++) stepElimination(state, 0.25);
      assert.notEqual(state.winner, null, `${count} players / ${lives} lives stalled`);
      assert.deepEqual(
        state.seats.filter((s) => s.remaining > 0),
        [state.seats[state.winner]]
      );
      assert.equal(state.round, count * lives - state.seats[state.winner].remaining);
      assert.ok(state.seats.every((s) => s.remaining >= 0));
    }
});

test('stalled two-wall rallies deflect only on a rebound, never during open travel', () => {
  const state = createElimination(4);
  state.seats[1].remaining = state.seats[3].remaining = 0;
  state.quiet = 8 * 120 - 1;
  Object.assign(state.puck, { vx: 1.6, vz: 0 });
  stepElimination(state, 0.25, state.seats);
  assert.equal(state.puck.vx, 1.6);
  assert.equal(state.puck.vz, 0);
  assert.equal(state.impacts, 0);
  stepElimination(state, 0.25, state.seats);
  stepElimination(state, 0.25, state.seats);
  assert.equal(state.lastImpact, 'post');
  assert.ok(state.puck.vx < 0);
  assert.notEqual(state.puck.vz, 0);
  assert.equal(state.round, 0);
  state.puck.vx = state.puck.vz = 0;
  stepElimination(state, tick, state.seats);
  assert.ok(Math.hypot(state.puck.vx, state.puck.vz) > 0);
});

test('two stationary human mallets do not become bots or lock a symmetric serve indefinitely', () => {
  const state = createElimination(2, 1);
  const hold = state.seats.map(({ x, z }) => ({ x, z }));
  Object.assign(state.puck, { vx: 0, vz: 1.4 });
  for (let i = 0; i < 4 * 90 && state.winner === null; i++) stepElimination(state, 0.25, hold);
  assert.notEqual(state.winner, null);
  assert.deepEqual(
    state.seats.map(({ x, z }) => ({ x, z })),
    hold
  );
});

test('an out-of-sector swipe slides along the nearest divider, not into the narrow apex', () => {
  const state = createElimination(6);
  const target = { x: 0.66, z: 0.3 };
  stepElimination(state, 0.25, [target]);
  const { half } = tableEdges(6)[0];
  const hand = state.seats[0];
  assert.ok(hand.x > 0.1 && hand.z > target.z);
  // Displacement from the constrained point is perpendicular to the divider.
  near(half * (target.x - hand.x) + (target.z - hand.z), 0);
  stepElimination(state, 0.25, [{ x: Number.MAX_VALUE, z: Number.MAX_VALUE }]);
  assert.ok(Number.isFinite(hand.x) && Number.isFinite(hand.z));
});

test('a glancing shot is judged at the post crossing, before tangential overshoot', () => {
  for (const sign of [-1, 1]) {
    const state = createElimination(5);
    const side = tableEdges(5)[0].goal - PUCK_RADIUS;
    Object.assign(state.puck, {
      x: side + sign * 0.009,
      z: 1 - PUCK_RADIUS - 0.002,
      vx: -sign * 2,
      vz: 2
    });
    stepElimination(state, tick);
    assert.equal(state.round, sign === 1 ? 0 : 1);
    if (sign === 1) assert.equal(state.lastImpact, 'post');
  }
});
