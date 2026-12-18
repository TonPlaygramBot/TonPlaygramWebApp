import test from 'node:test';
import assert from 'node:assert/strict';
import { nextCheckersAnimationStart, visitCheckersAnimationFrame } from './checkersPresentation.js';

const jump = (id, startedAt) => ({ id, type: 'move', startedAt, duration: 100 });

test('an expired chain jump cannot overwrite the following jump’s active hand pose', () => {
  const first = jump('first', 0);
  const second = jump('second', nextCheckersAnimationStart([first], 0));
  const frames = [first, second];
  const seen = [];
  let pose;
  visitCheckersAnimationFrame(frames, (animation, index) => {
    const progress = Math.min(1, (110 - animation.startedAt) / animation.duration);
    pose = progress === 1 ? 'rest' : animation.id;
    seen.push(animation.id);
    if (progress === 1) frames.splice(index, 1);
  });
  assert.deepEqual(seen, ['first', 'second']);
  assert.equal(pose, 'second');
  assert.deepEqual(frames, [second]);
});

test('removing multiple expired entries does not skip a jump or visit newly queued smoke early', () => {
  const first = jump('first', 0);
  const second = jump('second', 100);
  const third = jump('third', 200);
  const frames = [first, second, third];
  const seen = [];
  visitCheckersAnimationFrame(frames, (animation, index) => {
    seen.push(animation.id);
    if (animation === third) return;
    frames.splice(index, 1);
    frames.push({ type: 'smoke', id: animation.id + '-smoke' });
  });
  assert.deepEqual(seen, ['first', 'second', 'third']);
  assert.deepEqual(frames.map(a => a.id), ['third', 'first-smoke', 'second-smoke']);
});
