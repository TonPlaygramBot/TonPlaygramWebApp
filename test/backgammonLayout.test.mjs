import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAR,
  OFF,
  DISC,
  checkerPosition,
  labelPoint,
  localPoint,
  matchTarget,
  pointAt
} from '../webapp/src/games/backgammon/layout.mjs';
import { createGame, legalMoves, roll } from '../webapp/src/games/backgammon/rules.mjs';

test('both seats see point one at near right and point 24 at far right', () => {
  for (const seat of [0, 1]) {
    for (const [number, horizontal, vertical] of [
      [1, 1, 1],
      [12, -1, 1],
      [13, -1, -1],
      [24, 1, -1]
    ]) {
      const point = seat ? 24 - number : number - 1;
      const [x, , z] = checkerPosition(seat, seat, point, 0);
      assert.equal(Math.sign(x), horizontal);
      assert.equal(Math.sign(z), vertical);
      assert.equal(labelPoint(seat, point), String(number));
    }
    assert.equal(labelPoint(seat, BAR), 'Bar');
    assert.equal(labelPoint(seat, OFF), 'Off');
  }
});

test('picking every checker in all 24 stacks recovers the absolute point in either view', () => {
  for (const seat of [0, 1]) {
    for (let p = 0; p < 24; p++) {
      assert.equal(localPoint(seat, p), seat ? 23 - p : p);
      const positions = new Set();
      for (let i = 0; i < 15; i++) {
        const [x, y, z] = checkerPosition(seat, seat, p, i);
        assert.equal(pointAt(seat, x, z), p);
        assert.deepEqual(checkerPosition(seat, 1 - seat, p, i), [x, y, z]);
        positions.add([x, y, z].join(','));
        if (i >= 5) {
          const below = checkerPosition(seat, seat, p, i - 5);
          assert.ok(Math.abs(y - below[1] - DISC) < 1e-9);
        }
      }
      assert.equal(positions.size, 15);
    }
  }
});

test('both bars are identifiable, and only the local bearing tray accepts a drop', () => {
  for (const seat of [0, 1]) {
    for (const owner of [0, 1]) {
      for (let i = 0; i < 15; i++) {
        const [bx, , bz] = checkerPosition(seat, owner, BAR, i);
        assert.equal(Math.sign(bz), seat === owner ? 1 : -1);
        assert.equal(pointAt(seat, bx, bz), BAR);
        const [ox, , oz] = checkerPosition(seat, owner, OFF, i);
        assert.equal(pointAt(seat, ox, oz), seat === owner ? OFF : null);
      }
    }
    assert.equal(pointAt(seat, 1, 0), null);
    assert.equal(pointAt(seat, 0, -1), null);
    assert.equal(pointAt(seat, NaN, 0), null);
    assert.equal(pointAt(seat, 0, Infinity), null);
  }
});

test('picking resolves only legal steps and respects the selected bear-off die', () => {
  for (const seat of [0, 1]) {
    const opening = roll(createGame(), seat ? 1 : 6, seat ? 6 : 1);
    const moves = legalMoves(opening);
    const from = seat ? 0 : 23;
    const to = seat ? 6 : 17;
    assert.deepEqual(matchTarget(moves, from, to), { from, to, die: 6 });
    assert.equal(matchTarget(moves, from, seat ? 7 : 16), undefined);
    assert.equal(matchTarget(moves, BAR, to), undefined);

    // Two checkers on the three point can each bear off with either die.
    const home = { ...createGame(), turn: seat, phase: 'roll' };
    const third = seat ? 21 : 2;
    home.points.fill(0);
    home.points[third] = seat ? -2 : 2;
    home.points[23 - third] = seat ? 15 : -15;
    home.off[seat] = 13;
    const choices = legalMoves(roll(home, 6, 3));
    assert.equal(matchTarget(choices, third, OFF).die, 3);
    assert.equal(matchTarget(choices, third, OFF, 6).die, 6);
    assert.equal(matchTarget(choices, third, OFF, 2).die, 3);
  }
});
