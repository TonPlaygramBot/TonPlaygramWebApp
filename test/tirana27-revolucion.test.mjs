import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  begin, chapters, effects, goal, prints, readProgress, saveKey, saveProgress, step
} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';

const idle = { x: 0, y: 0, sprint: false, action: false };
const dt = 1 / 60;

test('every Revolucion mission can be completed by walking to the markers and following prompts', () => {
  assert.equal(chapters.length, 5);
  for (const [stage, chapter] of chapters.entries()) {
    const s = begin(stage);
    for (let frame = 0; !s.outcome && frame < 120 / dt; frame++) {
      const { near, target } = goal(s);
      const dx = target.x - s.player.x, dz = target.z - s.player.z;
      const length = Math.max(1, Math.hypot(dx, dz));
      const input = near ? { ...idle, action: !s.response } : { ...idle, x: dx / length, y: -dz / length };
      step(s, input, dt);
    }
    assert.equal(s.outcome, 'win', chapter.title);
    assert.equal(s.index, chapter.stops.length - 1);
    assert.equal(s.events.filter(e => e === 'objective').length, chapter.stops.length - 1);
    assert.equal(s.events.at(-1), 'win');
  }
});

test('sprinting ahead redirects the marker to Era until she catches up', () => {
  const s = begin(1);
  for (let i = 0; i < 180; i++) step(s, { ...idle, y: 1, sprint: true }, dt);
  assert.equal(goal(s).target, s.companion);
  assert.equal(goal(s).near, false);
  for (let i = 0; i < 240 && goal(s).waiting; i++) step(s, { ...idle, y: -1 }, dt);
  assert.equal(goal(s).target, s.chapter.stops[0]);
  assert.equal(s.companion.lost, false);
});

test('each street print grants its bonus once, even after leaving and returning', () => {
  for (const [type, print] of prints.entries()) {
    const s = begin(0);
    const item = s.pickups.find(p => p.type === type);
    s.resolve = 40;
    for (const { x, z } of [item, { x: 0, z: 0 }, item]) {
      Object.assign(s.player, { x, z });
      step(s, idle, dt);
    }
    assert.equal(item.taken, true);
    assert.equal(s.prints, 1 << type);
    assert.deepEqual(s.events, ['pickup']);
    assert.equal(s.resolve, 40 + (print.resolve || 0));
    assert.ok(Math.abs(s.seconds + s.elapsed - s.chapter.seconds - (print.time || 0)) < 1e-6);
    assert.ok(Math.abs(s.boost - Math.max(0, (print.boost || 0) - 2 * dt)) < 1e-6);
  }
});

test('a warning is harmless until the area activates and cannot hit twice', () => {
  const s = begin(1);
  s.nextEffect = 0;
  step(s, idle, dt);
  const area = s.hazards[0];
  assert.ok(area.age < 0);
  assert.deepEqual(s.events, ['warning']);
  const warningFrames = Math.floor(-area.age / dt) - 1;
  for (let i = 0; i < warningFrames; i++) step(s, idle, dt);
  assert.equal(s.resolve, 100);
  for (let i = 0; i < 120; i++) step(s, idle, dt);
  assert.equal(s.resolve, 100 - effects[area.type].damage);
  assert.deepEqual(s.events, ['warning', 'hit']);
});

test('releasing Live gradually drains the broadcast signal to zero', () => {
  const s = begin(3);
  const { x, z } = goal(s).stop;
  Object.assign(s.player, { x, z });
  for (let i = 0; i < 30; i++) step(s, { ...idle, action: true }, dt);
  const signal = s.progress;
  for (let i = 0; i < 30; i++) step(s, idle, dt);
  assert.ok(s.progress > 0 && s.progress < signal);
  for (let i = 0; i < 90; i++) step(s, idle, dt);
  assert.equal(s.progress, 0);
});

test('the finale waits for a release before the next call', () => {
  const s = begin(4);
  s.index = s.chapter.stops.length - 1;
  const { x, z } = goal(s).stop;
  Object.assign(s.player, { x, z });
  for (let i = 0; i < 180; i++) step(s, { ...idle, action: true }, dt);
  assert.equal(s.response, true);
  assert.equal(s.outcome, '');
  for (let i = 0; i < 60; i++) step(s, idle, dt);
  assert.equal(s.response, false);
});

test('timeout and dispersal stop play until a fresh start', () => {
  const s = begin(0);
  s.seconds = dt;
  step(s, idle, dt);
  assert.equal(s.outcome, 'timeout');
  const retry = begin(0);
  // The initial spawn receives cosmetic droplets only. Exercise loss of the
  // last resolve point on the slick inner marking instead.
  retry.player.z = -10;
  retry.resolve = effects.water.damage;
  for (let i = 0; i < retry.chapter.seconds / dt && !retry.outcome; i++) step(retry, idle, dt);
  assert.equal(retry.outcome, 'dispersed');
  assert.equal(retry.resolve, 0);
  assert.ok(retry.events.includes('splash'));
  const end = structuredClone(retry);
  step(retry, { ...idle, y: 1 }, dt);
  assert.deepEqual(retry, end);
});

test('a finished campaign round-trips separately and invalid or blocked storage is safe', () => {
  const data = new Map([['career', 'unchanged']]);
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const progress = { completed: chapters.length, prints: 33 };
  assert.equal(saveProgress(storage, progress), true);
  assert.deepEqual(readProgress(storage), progress);
  assert.equal(data.get('career'), 'unchanged');
  data.set(saveKey, '{"completed":2,"prints":-1}');
  assert.deepEqual(readProgress(storage), { completed: 2, prints: 0 });
  for (const raw of ['{', '{"completed":-1}', '{"completed":1.5}', '{"completed":99}']) {
    data.set(saveKey, raw);
    assert.deepEqual(readProgress(storage), { completed: 0, prints: 0 });
  }
  assert.equal(saveProgress(undefined, progress), false);
  assert.deepEqual(readProgress(undefined), { completed: 0, prints: 0 });
});
