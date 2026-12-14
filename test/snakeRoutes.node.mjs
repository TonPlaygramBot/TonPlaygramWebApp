import test from 'node:test';
import assert from 'node:assert/strict';
import { balanceLocalRoutes } from '../webapp/src/utils/snakeRoutes.mjs';

test('a crowded local board gets ladders without touching the reserved or bonus squares', () => {
  const snakes = { 14: 10, 27: 21, 36: 31, 41: 39, 47: 43 };
  const ladders = {};
  balanceLocalRoutes(snakes, ladders);
  assert.deepEqual(snakes, { 14: 10, 36: 31, 47: 43 });
  assert.deepEqual(ladders, { 21: 27, 39: 41 });
});

test('a board with alternating routes keeps all existing climbs and drops', () => {
  const snakes = { 14: 9, 33: 27 };
  const ladders = { 3: 7, 17: 22 };
  balanceLocalRoutes(snakes, ladders);
  assert.deepEqual(snakes, { 14: 9, 33: 27 });
  assert.deepEqual(ladders, { 3: 7, 17: 22 });
});
