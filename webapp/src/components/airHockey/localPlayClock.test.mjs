import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalPlayClock } from './localPlayClock.mjs';

test('a local overlay suspends play and discards the first resumed interval', () => {
  const clock = createLocalPlayClock();
  assert.equal(clock.elapsed(16, false), 16);
  assert.equal(clock.elapsed(16, true), 0);
  for (let i = 0; i < 600; i++) assert.equal(clock.elapsed(16, true), 0);
  assert.equal(clock.elapsed(100, false), 0);
  assert.equal(clock.elapsed(16, false), 16);
});

test('a tab switch between RAF callbacks does not advance the match', () => {
  const clock = createLocalPlayClock();
  clock.pause();
  assert.equal(clock.elapsed(100, false), 0);
  assert.equal(clock.elapsed(17, false), 17);
});

test('delayed serve waits for 1.5 seconds of actual simulation and fires exactly once', () => {
  const clock = createLocalPlayClock();
  const dt = 1 / 120;
  let served = 0;
  clock.deferServe(1.5, () => { served += 1; });
  for (let i = 0; i < 36; i++) assert.equal(clock.advanceServe(dt), true);
  let lag = 0;
  for (let i = 0; i < 300; i++) {
    lag += clock.elapsed(16, true) / 1000;
    while (lag >= dt) { clock.advanceServe(dt); lag -= dt; }
  }
  assert.equal(served, 0);
  assert.equal(clock.elapsed(100, false), 0);
  for (let i = 0; i < 143; i++) assert.equal(clock.advanceServe(dt), true);
  assert.equal(served, 0);
  assert.equal(clock.advanceServe(dt), true);
  assert.equal(served, 1);
  assert.equal(clock.advanceServe(dt), false);
  assert.equal(served, 1);
});
