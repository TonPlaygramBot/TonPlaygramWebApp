import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  eliminationOptions,
  eliminationPath,
  goalLimits,
  seatCounts
} from '../webapp/src/components/airHockey/eliminationOptions.mjs';

function launch(...args) {
  const url = new URL(eliminationPath(...args), 'https://example.test');
  assert.equal(url.pathname, '/games/airhockey');
  assert.equal(url.searchParams.get('type'), 'elimination');
  for (const key of ['tableId', 'accountId', 'token', 'amount', 'resumeKey']) {
    assert.equal(url.searchParams.has(key), false);
  }
  return eliminationOptions(url.searchParams);
}

test('free elimination supports every 2–6 player table and limit without classic stake data', () => {
  assert.deepEqual(seatCounts, [2, 3, 4, 5, 6]);
  assert.deepEqual(goalLimits, [1, 3, 5]);
  for (const count of seatCounts)
    for (const lives of goalLimits) {
      for (const mode of ['ai', 'create']) {
        assert.deepEqual(launch(count, lives, mode), {
          count,
          lives,
          friends: mode === 'create',
          code: ''
        });
      }
    }
});

test('a joining player sends only a room code, with no authority over room size and goal limit', () => {
  assert.deepEqual(launch(6, 5, 'join', ' ab02yz '), {
    code: 'AB02YZ',
    count: 4,
    lives: 3,
    friends: true
  });
  for (const room of ['', '12345', 'AB?00', 'ab1234&count=6', '1234567']) {
    assert.equal(eliminationPath(2, 3, 'join', room), null);
  }
});

test('invalid lobby choices are rejected and unsupported URL sizes recover safely', () => {
  for (const args of [
    [1, 1, 'ai'],
    [7, 3, 'create'],
    [5, 2, 'ai'],
    [4, 3, 'online']
  ]) {
    assert.equal(eliminationPath(...args), null);
  }
  assert.deepEqual(eliminationOptions(new URLSearchParams('count=-1&lives=NaN')), {
    count: 4,
    lives: 3,
    friends: false,
    code: ''
  });
});
