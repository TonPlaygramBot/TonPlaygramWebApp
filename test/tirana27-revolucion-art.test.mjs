import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, goal, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {
  artDuration, burstTimes, festivalFrame, paintTime, sculptureScale, stepArt
} from '../webapp/src/games/tiranastreets-november/revolucion/artActions.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
const dt = 1 / 60;
const durations = { egg: 1.95, tomato: 1.95, stone: 3.6, flame: 3.6, fireworks: 6.1, flour: 2.65 };
const kinds = Object.keys(durations);

for (const kind of kinds) {
  test(`${kind} art cues play once in sequence, even when frames skip past cue times`, () => {
    const fireworks = kind === 'fireworks';
    const times = fireworks ? [.65, 1.15, 1.65, 2.15, 2.65, 3.15, 3.65, 4.15, 4.65] : [.42, 1.06];
    const duration = durations[kind];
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
      assert.deepEqual(cues.map(c => c.cue), fireworks ? Array(9).fill('firework') : ['toss', kind]);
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

test('street sculptures unfold after the print lands, hold still, then shrink away', () => {
  for (const age of [0, paintTime / 2, paintTime, 3.6, 4]) assert.equal(sculptureScale(age), 0);
  for (const age of [1.55, 2, 2.5, 3]) assert.equal(sculptureScale(age), 1);
  for (const [start, end, direction] of [[paintTime, 1.55, 1], [3, 3.6, -1]]) {
    const scale = t => sculptureScale(start + (end - start) * t);
    for (let i = 1; i <= 20; i++) {
      const delta = direction * (scale(i / 20) - scale((i - 1) / 20));
      assert.ok(delta > 0 && delta < .15, `unexpected scale change at step ${i}`);
    }
    assert.ok(Math.abs(scale(.01) - scale(0)) < .005);
    assert.ok(Math.abs(scale(1) - scale(.99)) < .005);
  }
});

test('the festival light illuminates one more star at each burst and skips flashes in reduced motion', () => {
  for (const [i, beat] of burstTimes.entries()) {
    const raised = { lit: i + 1, glow: 1, lift: 1, reveal: 1 };
    assert.equal(festivalFrame(beat - .001).lit, i);
    assert.deepEqual(festivalFrame(beat), raised);
    assert.deepEqual(festivalFrame(beat, true), { ...raised, glow: 0 });
    assert.ok(festivalFrame(beat + .25).glow < 1);
    assert.deepEqual(festivalFrame(beat), raised);
  }
});

test('the two-handed pose holds through the finale, lowers gradually, and resets', () => {
  const end = artDuration('fireworks');
  for (const age of [-dt, end, end + dt]) {
    for (const reduced of [false, true]) {
      assert.deepEqual(festivalFrame(age, reduced), { lit: 0, glow: 0, lift: 0, reveal: 0 });
    }
  }
  for (let i = 0; i * dt < end; i++) {
    const age = i * dt;
    const { lit, glow, lift, reveal } = festivalFrame(age);
    assert.equal(lit, burstTimes.filter(time => time <= age).length);
    assert.equal(festivalFrame(age, true).glow, 0);
    for (const value of [lift, reveal, glow]) assert.ok(value >= 0 && value <= 1);
    if (age >= burstTimes[0] && age <= burstTimes.at(-1)) assert.equal(lift * reveal, 1);
    if (age > burstTimes.at(-1)) {
      const next = festivalFrame(age + dt);
      for (const drop of [lift - next.lift, reveal - next.reveal]) assert.ok(drop >= 0 && drop < .5);
    }
  }
});

test('a long frame preserves the same animation and emits every crossed cue', () => {
  const cues = [];
  const art = stepArt(null, 'fireworks', .65, cues);
  assert.deepEqual(cues, ['firework']);
  assert.equal(stepArt(art, undefined, 2.1, cues), art);
  assert.deepEqual(cues, Array(5).fill('firework'));
  assert.equal(stepArt(art, undefined, 2, cues), art);
  assert.deepEqual(cues, Array(9).fill('firework'));
  assert.equal(stepArt(art, undefined, 1.5, cues), null);
  assert.equal(cues.length, 9);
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
    // Cross the foamy patch before the first checkpoint retires its source.
    plain.nextEffect = decorated.nextEffect = 1.25;
    for (let i = 0; i < 600; i++) {
      const { near, stop } = goal(plain);
      const input = near ? { ...idle, action: true } : {
        ...idle, x: stop.x - plain.player.x, y: plain.player.z - stop.z, sprint: i < 40
      };
      step(plain, input, dt);
      step(decorated, i % 270 === 0 ? { ...input, art } : input, dt);
    }
    assert.ok(plain.index > 0 && plain.events.includes('hit') && plain.events.includes('pickup'));
    assert.ok(plain.events.indexOf('hit') < plain.events.indexOf('drain'));
    for (const key of ['player', 'stamina', 'boost', 'index', 'progress', 'resolve', 'seconds', 'prints', 'pickups', 'hazards', 'trucks', 'wet', 'slip']) {
      assert.deepEqual(decorated[key], plain[key], `${art} changed ${key}`);
    }
  }
});
