import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, chapters, distance, radius, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { cheerBeats, cheerBonus, cheerPulse, cheerStatus } from '../webapp/src/games/tiranastreets-november/revolucion/cheer.mjs';
import { keepInLane } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
const tap = { ...idle, cheer: true };
const dt = 1 / 60;
const pickupRadius = 1.65;

function collect(stage = 0) {
  const s = begin(stage);
  const { x, z } = s.cheer;
  Object.assign(s.player, { x, z });
  step(s, idle, dt);
  assert.equal(cheerStatus(s), 'ready');
  assert.deepEqual(s.events.splice(0), ['pickup']);
  return s;
}

test('every mission has an accessible cheer pickup clear of prints, gear and objectives', () => {
  for (const [stage, chapter] of chapters.entries()) {
    const s = collect(stage);
    const { x, z } = s.cheer;
    const point = { x, z };
    keepInLane(point, stage);
    assert.equal(point.x, x);
    assert.ok(z >= -72 && z <= 3);
    for (const item of [...s.pickups, ...s.gearPickups]) {
      assert.ok(distance(item, s.cheer) > 2 * pickupRadius, chapter.place);
    }
    for (const stop of chapter.stops) assert.ok(distance(stop, s.cheer) > radius + pickupRadius, stop.label);
    assert.equal(s.prints, 0);
    assert.ok(Object.values(s.equipped).every(value => !value));
  }
});

test('the cheer must be collected once per attempt and cannot interrupt or queue behind street art', () => {
  const s = begin(0);
  s.player.x = s.cheer.x;
  s.player.z = s.cheer.z + pickupRadius + .01;
  step(s, tap, dt);
  assert.equal(cheerStatus(s), 'missing');
  s.player.z -= .02;
  step(s, idle, dt);
  assert.equal(cheerStatus(s), 'ready');
  step(s, { ...idle, art: 'egg' }, dt);
  assert.equal(cheerStatus(s), 'busy');
  step(s, tap, dt);
  assert.equal(s.cheer.age, -1);
  for (let i = 0; i < 125; i++) step(s, idle, dt);
  assert.deepEqual(s.events, ['pickup', 'toss', 'egg']);
  assert.equal(cheerStatus(s), 'ready');
  const retry = begin(0);
  assert.equal(retry.cheer.taken, false);
  assert.equal(cheerStatus(retry), 'missing');
});

test('four beats grant four seconds only on the last beat, once per objective', () => {
  assert.deepEqual(cheerBeats, [.25, .75, 1.25, 1.75]);
  assert.equal(cheerBonus, 4);
  for (const age of cheerBeats) assert.ok(cheerPulse(age) > .99);
  for (const age of [-1, 0, .5, 1, 1.5, 2.1]) assert.ok(cheerPulse(age) < .01);
  for (const frame of [dt, .13]) {
    const s = collect();
    const start = s.seconds;
    const cues = [];
    for (let i = 0; i * frame < 2.7; i++) {
      const cheer = i === 0 || i === 4 || i * frame > 2.3;
      step(s, { ...idle, cheer, art: i === 2 ? 'tomato' : undefined }, frame);
      const elapsed = (i + 1) * frame;
      for (const cue of s.events.splice(0)) {
        const beat = cheerBeats[cues.length];
        assert.ok(elapsed >= beat - 1e-8 && elapsed <= beat + frame + 1e-8, cue);
        cues.push(cue);
      }
      assert.equal(s.art, null);
      if (elapsed < 2.1 - 1e-8) assert.equal(cheerStatus(s), 'playing');
      if (elapsed > 2.1 + frame) assert.equal(cheerStatus(s), 'spent');
      const bonus = cues.includes('encore') ? cheerBonus : 0;
      assert.ok(Math.abs(s.seconds - (start - elapsed + bonus)) < 1e-8);
    }
    assert.deepEqual(cues, ['cheer', 'cheer', 'cheer', 'encore']);
    assert.equal(s.cheer.age, -1);
    assert.equal(s.cheer.usedAt, s.index);
    step(s, { ...idle, art: 'tomato' }, dt);
    assert.equal(s.art.kind, 'tomato');
  }
});

test('an expired mission cannot earn an encore after the timer stops', () => {
  const s = collect();
  s.seconds = 1.5;
  step(s, tap, dt);
  for (let i = 0; i < 150; i++) step(s, idle, dt);
  assert.equal(s.outcome, 'timeout');
  assert.equal(s.seconds, 0);
  assert.deepEqual(s.events, ['cheer', 'cheer', 'cheer', 'lose']);
});

test('a rally can finish during a cheer and the next objective grants a fresh use', () => {
  const s = collect();
  const { x, z } = s.chapter.stops[0];
  Object.assign(s.player, { x, z });
  const control = structuredClone(s);
  for (let i = 0; i < 135; i++) {
    const input = { ...idle, action: true, x: i < 5 ? 1 : 0, sprint: i < 5 };
    step(control, input, dt);
    step(s, { ...input, cheer: i === 0 }, dt);
  }
  assert.equal(s.index, 1);
  for (const key of ['player', 'index', 'joined', 'progress', 'stamina', 'resolve', 'prints', 'equipped']) {
    assert.deepEqual(s[key], control[key], key);
  }
  assert.ok(Math.abs(s.seconds - control.seconds - cheerBonus) < 1e-8);
  assert.equal(cheerStatus(s), 'ready');
  step(s, tap, dt);
  assert.equal(cheerStatus(s), 'playing');
});
