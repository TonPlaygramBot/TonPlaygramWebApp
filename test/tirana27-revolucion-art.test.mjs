import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, goal, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { stepArt } from '../webapp/src/games/tiranastreets-november/revolucion/artActions.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
const dt = 1 / 60;
const kinds = ['egg', 'tomato', 'stone', 'flame', 'fireworks'];

for (const kind of kinds) {
  test(`${kind} art cues play once in sequence, even when frames skip past cue times`, () => {
    const fireworks = kind === 'fireworks';
    const times = fireworks ? [.65, 1.15, 1.65, 2.15, 2.65] : [.42, 1.06];
    const duration = fireworks ? 4.1 : 1.95;
    for (const frame of [dt, .11]) {
      const s = begin(0);
      s.nextEffect = 10;
      const cues = [];
      let ended;
      for (let i = 0; i * frame < duration + .5; i++) {
        // A second request while busy must neither interrupt nor queue.
        const art = i === 0 ? kind : i === 2 ? (fireworks ? 'egg' : 'fireworks') : undefined;
        step(s, art ? { ...idle, art } : idle, frame);
        for (const cue of s.events.splice(0)) cues.push({ cue, time: s.elapsed });
        if (!s.art) ended ??= s.elapsed;
        else {
          assert.equal(s.art.kind, kind);
          assert.ok(s.art.age >= 0 && s.art.age <= s.elapsed);
        }
      }
      assert.deepEqual(cues.map(c => c.cue), fireworks ? Array(5).fill('firework') : ['toss', kind]);
      const actual = [...cues.map(c => c.time), ended];
      for (const [i, expected] of [...times, duration].entries()) {
        const at = actual[i];
        assert.ok(at >= expected - 1e-8 && at <= expected + frame + 1e-8, `expected ${expected}s, got ${at}s`);
      }
      assert.equal(s.art, null);
      step(s, { ...idle, art: 'tomato' }, frame);
      assert.equal(s.art.kind, 'tomato');
    }
  });
}

test('a long frame preserves the same animation and emits every crossed cue', () => {
  const cues = [];
  const art = stepArt(null, 'fireworks', .65, cues);
  assert.deepEqual(cues, ['firework']);
  assert.equal(stepArt(art, undefined, 2.1, cues), art);
  assert.deepEqual(cues, Array(5).fill('firework'));
  assert.equal(stepArt(art, undefined, 1.5, cues), null);
  assert.equal(cues.length, 5);
});

test('unknown art requests are ignored, and a stopped mission cannot emit more cues', () => {
  const s = begin(0);
  for (const art of ['unknown', 'constructor', '__proto__', null, 0]) step(s, { ...idle, art }, dt);
  assert.equal(s.art, null);
  assert.deepEqual(s.events, []);
  step(s, { ...idle, art: 'fireworks' }, dt);
  s.seconds = dt;
  step(s, idle, dt);
  assert.equal(s.outcome, 'timeout');
  const end = structuredClone(s);
  for (let i = 0; i < 300; i++) step(s, { ...idle, art: 'stone' }, dt);
  assert.deepEqual(s, end);
  const retry = begin(0);
  assert.equal(retry.art, null);
  assert.deepEqual(retry.events, []);
});

test('art leaves movement, sprint, rally progress, pickups and hazard damage unchanged', () => {
  for (const art of kinds) {
    const plain = begin(0), decorated = begin(0);
    plain.resolve = decorated.resolve = 65;
    for (let i = 0; i < 600; i++) {
      const { near, stop } = goal(plain);
      const input = near ? { ...idle, action: true } : {
        ...idle, x: stop.x - plain.player.x, y: plain.player.z - stop.z, sprint: i < 40
      };
      step(plain, input, dt);
      step(decorated, i % 270 === 0 ? { ...input, art } : input, dt);
    }
    assert.ok(plain.index > 0 && plain.events.includes('hit') && plain.events.includes('pickup'));
    for (const key of ['player', 'stamina', 'boost', 'index', 'progress', 'resolve', 'seconds', 'prints', 'pickups', 'hazards']) {
      assert.deepEqual(decorated[key], plain[key], `${art} changed ${key}`);
    }
  }
});
