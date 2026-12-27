import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseMove,
  createGame,
  legalMoves,
  move,
  pipCount,
  roll
} from '../webapp/src/games/backgammon/rules.mjs';

function onBoard(state, seat) {
  return state.points.reduce((sum, count) => sum + Math.max(0, seat ? -count : count), 0);
}

function position(stacks, turn = 0, bar = [0, 0]) {
  const state = { ...createGame(), turn, phase: 'roll', bar };
  Object.assign(state.points.fill(0), stacks);
  state.off = [0, 1].map((s) => 15 - bar[s] - onBoard(state, s));
  return state;
}

test('opening gives both dice to the higher roller, leaving the input untouched', () => {
  const start = createGame();
  assert.deepEqual(
    start.points,
    [-2, 0, 0, 0, 0, 5, 0, 3, 0, 0, 0, -5, 5, 0, 0, 0, -3, 0, -5, 0, 0, 0, 0, 2]
  );
  assert.equal(pipCount(start, 0), 167);
  assert.equal(pipCount(start, 1), 167);
  assert.deepEqual(legalMoves(start), []);
  assert.equal(chooseMove(start), null);
  assert.equal(roll(start, 6, 1).turn, 0);
  const opening = roll(start, 1, 6);
  assert.equal(opening.turn, 1);
  assert.deepEqual(opening.remaining, [1, 6]);
  const mid = move(opening, 0, 6, 6);
  assert.equal(pipCount(mid, 1), 161);
  assert.deepEqual(mid.remaining, [1]);
  const end = move(mid, 0, 1, 1);
  assert.equal(end.phase, 'roll');
  assert.equal(end.turn, 0);
  assert.equal(end.passed, null);
  assert.deepEqual(end.remaining, []);
  assert.deepEqual(end.dice, [1, 6]);
  assert.deepEqual(end.lastMove, { from: 0, to: 1, die: 1 });
  assert.deepEqual(start, createGame());
  assert.deepEqual(opening, roll(createGame(), 1, 6));
});

test('invalid dice, opening ties, out-of-phase actions and forged moves throw', () => {
  const start = createGame();
  for (const value of [0, 7, 1.5, NaN, '2', null, undefined]) {
    assert.throws(() => roll(start, 6, value), RangeError);
  }
  assert.throws(() => roll(start, 4, 4));
  assert.throws(() => move(start, 23, 22, 1));
  const state = roll(start, 6, 1);
  assert.throws(() => roll(state, 6, 1));
  assert.throws(() => move(state, 23, 22, 6));
  assert.throws(() => move(state, 23, 17, '6'));
  assert.throws(() => move(state, 23, 16, 7));
  assert.throws(() => move(state, 0, 1, 1));
  assert.throws(() => move(state, 5, 24, 6));
});

test('bar entry takes priority and hits a lone opposing checker', () => {
  const state = roll(position({ 11: 14, 21: -1, 23: -2 }, 0, [1, 0]), 1, 3);
  assert.deepEqual(legalMoves(state), [{ from: -1, to: 21, die: 3 }]);
  assert.throws(() => move(state, 11, 10, 1));
  const entered = move(state, -1, 21, 3);
  assert.deepEqual(entered.bar, [0, 1]);
  assert.equal(entered.points[21], 1);
  assert.equal(pipCount(entered, 0), pipCount(state, 0) - 3);
  assert.equal(pipCount(entered, 1), pipCount(state, 1) + 22);
  assert.deepEqual(state.bar, [1, 0]);
  assert.equal(state.points[21], -1);
});

test('a closed entry passes the roll, and a partial entry ends the turn', () => {
  const start = position({ 0: 2, 5: 2, 12: -13 }, 1, [0, 2]);
  const blocked = roll(start, 1, 6);
  assert.equal(blocked.passed, 1);
  assert.equal(blocked.turn, 0);
  assert.equal(blocked.phase, 'roll');
  assert.deepEqual(blocked.dice, [1, 6]);
  assert.deepEqual(blocked.remaining, []);
  assert.equal(roll(blocked, 3, 4).passed, null);
  const partial = move(roll(start, 2, 6), -1, 1, 2);
  assert.equal(partial.phase, 'roll');
  assert.equal(partial.passed, null);
  assert.equal(partial.turn, 0);
  assert.deepEqual(partial.bar, [0, 1]);
  assert.deepEqual(partial.lastMove, { from: -1, to: 1, die: 2 });
});

test('rejects a step that strands a die if both can be played', () => {
  const state = roll(position({ 10: 1, 8: 1, 4: -2 }), 2, 4);
  assert.throws(() => move(state, 10, 8, 2));
  assert.deepEqual(legalMoves(state), [
    { from: 10, to: 6, die: 4 },
    { from: 8, to: 6, die: 2 }
  ]);
});

test('prefers a larger usable die when only one can be used', () => {
  const high = roll(position({ 8: 1, 5: -2 }), 1, 2);
  assert.deepEqual(legalMoves(high), [{ from: 8, to: 6, die: 2 }]);
  const low = roll(position({ 8: 1, 5: -2, 6: -2 }), 1, 2);
  assert.deepEqual(legalMoves(low), [{ from: 8, to: 7, die: 1 }]);
});

test('doubles give four steps, stopping early when blocked', () => {
  const start = roll(position({ 10: 1, 8: 1, 4: -2 }), 2, 2);
  assert.deepEqual(start.remaining, [2, 2, 2, 2]);
  assert.equal(legalMoves(start).length, 2);
  const mid = move(move(start, 10, 8, 2), 8, 6, 2);
  assert.deepEqual(mid.remaining, [2, 2]);
  assert.deepEqual(legalMoves(mid), [{ from: 8, to: 6, die: 2 }]);
  const end = move(mid, 8, 6, 2);
  assert.equal(end.phase, 'roll');
  assert.deepEqual(end.dice, [2, 2]);
  assert.deepEqual(end.remaining, []);
  assert.equal(end.points[6], 2);
});

test('bearing off requires all home, with oversized dice only for the farthest checker', () => {
  const start = roll(position({ 6: 1, 5: 1, 3: 1, 23: -15 }), 6, 3);
  assert.throws(() => move(start, 5, 24, 6));
  const home = move(start, 6, 3, 3);
  assert.deepEqual(legalMoves(home), [{ from: 5, to: 24, die: 6 }]);
  const oversize = roll(position({ 18: -1, 21: -1, 0: 15 }, 1), 6, 3);
  assert.throws(() => move(oversize, 21, 24, 6));
  const exact = move(oversize, 21, 24, 3);
  assert.equal(exact.off[1], 14);
  const larger = roll(position({ 19: -1, 21: -1, 0: 15 }, 1), 6, 3);
  assert.equal(move(larger, 19, 24, 6).off[1], 14);
});

test('wins, gammons and backgammons use the losing seat’s off, home and bar', () => {
  for (const [stacks, seat, bar, multiplier] of [
    [{ 0: 1, 5: -14 }, 0, [0, 0], 1],
    [{ 0: 1, 6: -15 }, 0, [0, 0], 2],
    [{ 0: 1, 5: -15 }, 0, [0, 0], 3],
    [{ 23: -1, 17: 14 }, 1, [1, 0], 3],
    [{ 23: -1, 18: 15 }, 1, [0, 0], 3],
    [{ 23: -1, 17: 15 }, 1, [0, 0], 2]
  ]) {
    const state = roll(position(stacks, seat, bar), 3, 6);
    const won = move(state, seat ? 23 : 0, 24, 6);
    assert.equal(won.phase, 'won');
    assert.equal(won.winner, seat);
    assert.equal(won.multiplier, multiplier);
    assert.equal(won.off[seat], 15);
    assert.equal(pipCount(won, seat), 0);
    assert.deepEqual(legalMoves(won), []);
    assert.throws(() => roll(won, 1, 6));
  }
});

test('hard AI combines the opening 3 and 1 to make the five point', () => {
  let state = roll(createGame(), 3, 1);
  assert.ok(legalMoves(state).some((m) => m.from === 7 && m.to === 4));
  const easy = chooseMove(state, 'easy');
  assert.doesNotThrow(() => move(state, easy.from, easy.to, easy.die));
  for (let i = 0; i < 2; i++) {
    const step = chooseMove(state, 'hard');
    state = move(state, step.from, step.to, step.die);
  }
  assert.equal(state.points[4], 2);
});

test('complete seeded AI games conserve every checker and end legally', () => {
  for (const difficulty of ['normal', 'hard']) {
    let seed = 150;
    function die() {
      seed = (seed * 48271) % 2147483647;
      return 1 + (seed % 6);
    }
    let state = roll(createGame(), 2, 5);
    for (let i = 0; i < 1000 && state.phase !== 'won'; i++) {
      if (state.phase === 'roll') {
        state = roll(state, die(), die());
      } else {
        const { from, to, die } = chooseMove(state, difficulty);
        state = move(state, from, to, die);
      }
      for (const seat of [0, 1]) {
        assert.equal(onBoard(state, seat) + state.bar[seat] + state.off[seat], 15);
      }
    }
    assert.equal(state.phase, 'won');
    assert.equal(state.off[state.winner], 15);
  }
});
