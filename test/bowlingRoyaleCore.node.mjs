import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LANE, PIN_LAYOUT, FULL_RACK, createBowlingMatch, scoreBowlingFrames,
  applyBowlingRoll, commitBowlingDelivery, simulateBowlingRoll, planBowlingAi,
  bowlingCareerTelemetry
} from '../webapp/src/games/bowling-royale/bowlingCore.mjs';

const alone = () => createBowlingMatch({ players: [{ id: 'player', name: 'You' }] });
const deliver = (match, values) => values.reduce(applyBowlingRoll, match);
const firstNineGutters = () => deliver(alone(), Array(18).fill(0));
const strongDelivery = { start: -.75, aim: .04, power: .55, spin: 0 };

test('fixed lane data has ten numbered pins on four rows, with mirrored centers', () => {
  assert.equal(FULL_RACK, 1023);
  assert.deepEqual(PIN_LAYOUT.map(({ id }) => id), [1,2,3,4,5,6,7,8,9,10]);
  assert.equal(PIN_LAYOUT[0].z, LANE.pinDeckZ);
  assert.equal(PIN_LAYOUT[0].x, 0);
  assert.ok(PIN_LAYOUT[9].z < LANE.length);
  for (const pin of PIN_LAYOUT) {
    assert.ok(Math.abs(pin.x) < LANE.width / 2);
    assert.ok(PIN_LAYOUT.some(({ x, z }) => x === -pin.x && z === pin.z));
  }
});

test('perfect ten-pin game gives 300 only after all twelve deliveries', () => {
  let match = deliver(alone(), Array(11).fill(10));
  assert.equal(match.complete, false);
  assert.deepEqual(match.players[0].frames[9], [10, 10]);
  assert.equal(match.standingMask, FULL_RACK);
  match = applyBowlingRoll(match, 10);
  assert.equal(match.complete, true);
  assert.equal(match.players[0].score, 300);
  assert.deepEqual(scoreBowlingFrames(match.players[0].frames).map(({ total }) => total),
    [30,60,90,120,150,180,210,240,270,300]);
  assert.throws(() => applyBowlingRoll(match, 0), /ended/);
});

test('spare-heavy game awards one bonus only and resolves to 150', () => {
  const match = deliver(alone(), Array(21).fill(5));
  assert.equal(match.complete, true);
  assert.equal(match.players[0].score, 150);
  assert.deepEqual(scoreBowlingFrames(match.players[0].frames)[9].symbols, ['5', '/', '5']);
});

test('published score mechanics combine ten-pin mixed frame examples without double counting', () => {
  const frames = [[10], [7,3], [9,0], [10], [0,8], [8,2], [0,6], [10], [10], [10,8,1]];
  const match = deliver(alone(), frames.flat());
  assert.deepEqual(match.players[0].frames, frames);
  assert.deepEqual(scoreBowlingFrames(frames).map(({ subtotal }) => subtotal), [20,19,9,18,8,10,6,30,28,19]);
  assert.equal(match.players[0].score, 167);
});

test('pending bonuses remain blank until the exact next deliveries exist', () => {
  const one = applyBowlingRoll(alone(), 10);
  assert.deepEqual(scoreBowlingFrames(one.players[0].frames)[0],
    { rolls: [10], symbols: ['X'], subtotal: null, total: null, pending: true, complete: true });
  const two = applyBowlingRoll(one, 2);
  assert.equal(two.players[0].score, 0);
  const three = applyBowlingRoll(two, 5);
  const rows = scoreBowlingFrames(three.players[0].frames);
  assert.equal(rows[0].total, 17);
  assert.equal(rows[1].total, 24);
  assert.equal(three.players[0].score, 24);
  assert.deepEqual(one.players[0].frames[1], [], 'earlier state stays immutable');
});

test('tenth strike fill leaves partial rack, so a spare fill cannot exceed remaining pins', () => {
  let match = deliver(firstNineGutters(), [10,7]);
  assert.equal(match.standingPins, 3);
  assert.throws(() => applyBowlingRoll(match, 4), /standing rack/);
  match = applyBowlingRoll(match, 3);
  assert.equal(match.complete, true);
  assert.deepEqual(scoreBowlingFrames(match.players[0].frames)[9].symbols, ['X','7','/']);
  assert.equal(match.players[0].score, 20);
});

test('tenth spare earns a fresh rack and an open tenth has no fill', () => {
  const start = firstNineGutters();
  const spare = deliver(start, [7,3]);
  assert.equal(spare.standingMask, FULL_RACK);
  assert.equal(spare.complete, false);
  const filled = applyBowlingRoll(spare, 10);
  assert.deepEqual(scoreBowlingFrames(filled.players[0].frames)[9].symbols, ['7','/','X']);
  const open = deliver(start, [6,3]);
  assert.equal(open.complete, true);
  assert.equal(open.players[0].score, 9);
});

test('an individual rack persists until seat change and ties have no arbitrary winner', () => {
  let match = createBowlingMatch();
  match = applyBowlingRoll(match, 4);
  assert.deepEqual([match.activePlayer, match.frameIndex, match.standingPins], [0,0,6]);
  match = applyBowlingRoll(match, 6);
  assert.deepEqual([match.activePlayer, match.frameIndex, match.standingMask], [1,0,FULL_RACK]);
  match = applyBowlingRoll(match, 10);
  assert.deepEqual([match.activePlayer, match.frameIndex, match.standingMask], [0,1,FULL_RACK]);
  const tied = deliver(createBowlingMatch(), Array(40).fill(0));
  assert.equal(tied.complete, true);
  assert.equal(tied.winner, null);
  assert.deepEqual(tied.leaders, ['player','ai']);
});

test('deterministic contact delivers a real strike, unique events, and stable sampled travel', () => {
  const shot = simulateBowlingRoll(strongDelivery);
  assert.deepEqual(simulateBowlingRoll(strongDelivery), shot);
  assert.equal(shot.knockedCount, 10);
  assert.equal(shot.standingMask, 0);
  assert.deepEqual([...shot.knockedIds].sort((a,b) => a-b), PIN_LAYOUT.map((p) => p.id));
  assert.equal(shot.ballPath.at(0).z, 0);
  assert.ok(shot.ballPath.at(-1).z >= LANE.pinDeckZ);
  assert.ok(shot.ballPath.every((p, i) => i === 0 || p.t > shot.ballPath[i-1].t));
  assert.ok(shot.pinEvents.every((p, i) => Number.isFinite(p.dx) && Number.isFinite(p.dz) &&
    (i === 0 || p.t >= shot.pinEvents[i-1].t)));
  assert.ok(shot.duration >= shot.pinEvents.at(-1).t);
});

test('power changes arrival time; spin shifts path and an outside delivery gutters without a hit', () => {
  const fast = simulateBowlingRoll({ aim: 0, power: .95 });
  const slow = simulateBowlingRoll({ aim: 0, power: .2 });
  assert.ok(fast.pinEvents[0].t < slow.pinEvents[0].t);
  const [left, right] = [-.80,.80].map((spin) => simulateBowlingRoll({ aim: 0, power: .60, spin }));
  assert.ok(left.ballPath.find((point) => point.z > 14).x < -.045);
  assert.ok(right.ballPath.find((point) => point.z > 14).x > .045);
  const gutter = simulateBowlingRoll({ aim: .86, power: .90 });
  assert.equal(gutter.gutter, true);
  assert.ok(gutter.gutterTime < gutter.duration);
  assert.equal(gutter.knockedCount, 0);
  assert.equal(gutter.standingMask, FULL_RACK);
});

test('a spare delivery tests only standing pins and rival can find a corner', () => {
  const farCorner = 1 << 9;
  const controls = planBowlingAi({ standingMask: farCorner, seed: 8, difficulty: 'pro' });
  const result = simulateBowlingRoll(controls, farCorner);
  assert.deepEqual(result.knockedIds, [10]);
  assert.equal(result.standingMask, 0);
  assert.deepEqual(planBowlingAi({ standingMask: farCorner, seed: 8, difficulty: 'pro' }), controls);
  assert.ok(result.ballPath.length > 15 && result.ballPath.length < 200);
});

test('tampered pin counts, negative numbers, stale rack data and retaken deliveries are rejected', () => {
  const start = createBowlingMatch();
  assert.throws(() => simulateBowlingRoll({ power: NaN }), /finite/);
  assert.throws(() => simulateBowlingRoll({}, 1024), /mask/);
  assert.throws(() => applyBowlingRoll(start, -1), /standing/);
  const actual = simulateBowlingRoll({ ...strongDelivery, matchDeliveryCount: 0 });
  assert.throws(() => commitBowlingDelivery(start, { ...actual, knockedCount: 8 }), /rack/);
  assert.throws(() => commitBowlingDelivery(start, { ...actual, knockedIds: Array(10).fill(1) }), /rack/);
  const next = commitBowlingDelivery(start, actual);
  assert.equal(next.activePlayer, 1);
  assert.equal(next.standingMask, FULL_RACK);
  assert.throws(() => commitBowlingDelivery(next, actual), /different turn/);
});

test('player and seeded rival complete one real scored match in at most 42 deliveries', () => {
  let state = createBowlingMatch();
  for (let i = 0; !state.complete && i < 42; i++) {
    const controls = state.activePlayer === 0 ? { ...strongDelivery, aim: strongDelivery.aim + (i%7)*.045 }
      : planBowlingAi({ standingMask: state.standingMask, seed: 2291 + i, difficulty: 'normal' });
    state = commitBowlingDelivery(state, simulateBowlingRoll({
      ...controls, matchDeliveryCount: state.deliveryCount
    }, state.standingMask));
  }
  assert.equal(state.complete, true);
  assert.equal(state.players.every((p) => p.score > 25 && p.score <= 300), true);
  assert.ok(state.deliveryCount >= 24 && state.deliveryCount <= 42);
  assert.equal(state.players.every((p) => scoreBowlingFrames(p.frames).every(({ complete }) => complete)), true);
  const max = Math.max(...state.players.map(({ score }) => score));
  assert.deepEqual(state.leaders, state.players.filter(({ score }) => score === max).map(({ id }) => id));
  assert.equal(state.winner, state.leaders.length === 1 ? state.leaders[0] : null);
});

test('career outcomes originate from completed frame records, not mid-match display scores', () => {
  const live = deliver(alone(), [10,10]);
  assert.equal(bowlingCareerTelemetry(live, 'player'), null);
  const perfect = deliver(alone(), Array(12).fill(10));
  assert.deepEqual(bowlingCareerTelemetry(perfect, 'player'),
    { score: 300, pins: 120, strikes: 10, spares: 0, framesPlayed: 10 });
  assert.equal(bowlingCareerTelemetry(perfect, 'unknown'), null);
});
