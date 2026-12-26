import test from 'node:test';
import assert from 'node:assert/strict';
import { beginSwipe, sampleSwipe, readSwipe, swipeShot, TAP_POWER } from '../shared/tennis/swipe.js';

test('a delayed release softens a fast upward flick without changing its stroke', () => {
  for (const width of [320, 390, 480, 892]) {
    for (const height of [320, 480, 892]) {
      const span = Math.min(width, height);
      const gesture = beginSwipe(width / 2, 600, 0, width);
      const y = 600 - .32 * span;
      sampleSwipe(gesture, width / 2, y, 60);
      const flick = readSwipe(gesture);
      assert.equal(swipeShot({ ...gesture, width: span }), 'topspin');
      sampleSwipe(gesture, width / 2, y, 160);
      assert.equal(swipeShot({ ...gesture, width: span }), 'topspin');
      assert.ok(readSwipe(gesture).power < flick.power);
      sampleSwipe(gesture, width / 2 + 1, y + 1, 360);
      assert.equal(swipeShot({ ...gesture, width: span }), 'topspin');
      assert.equal(readSwipe(gesture).power, TAP_POWER);
      assert.ok(readSwipe(gesture).dy < -.99);
    }
  }
});

test('a deliberate slow upward stroke still lobs', () => {
  for (const width of [320, 390, 480, 892]) {
    const gesture = beginSwipe(width / 2, 600, 0, width);
    const y = 600 - .32 * width;
    for (let step = 1; step <= 12; step++)
      sampleSwipe(gesture, width / 2, 600 - .32 * width * step / 12, 420 * step / 12);
    assert.equal(swipeShot(gesture), 'lob');
    sampleSwipe(gesture, width / 2, y, 520);
    assert.equal(swipeShot(gesture), 'lob');
  }
});
