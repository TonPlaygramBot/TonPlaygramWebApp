import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';

const idle = { x: 0, y: 0, sprint: false, action: false };
const laser = { ...idle, neon: 'laser' };
const sling = { ...idle, neon: 'sling' };
const stars = ['sling', 'star1', 'star2', 'star3'];
const combo = ['laser', 'sling', 'star1', 'star2', 'neon'];

function start() {
  const s = begin(0);
  s.nextEffect = Infinity;
  s.resolve = 60;
  return s;
}

// One tap followed by idle frames, at 20 Hz.
function play(s, input, frames) {
  step(s, input, .05);
  for (let i = 1; i < frames; i++) step(s, idle, .05);
}

function checkIdle(s) {
  assert.equal(s.neon.age, -1);
  assert.equal(s.neon.slingAge, -1);
  assert.equal(s.neon.linked, false);
}

test('standalone stars pop on beat and end without a bonus at different frame rates', () => {
  for (const frame of [1 / 60, .13]) {
    const s = start();
    const times = [0, .55, .82, 1.09];
    let cues = 0;
    for (let i = 0; i * frame < 2.2; i++) {
      step(s, [sling, laser, sling][i] ?? idle, frame);
      while (cues < s.events.length) {
        const time = times[cues++];
        assert.ok(s.elapsed >= time - 1e-8 && s.elapsed <= time + frame + 1e-8);
      }
      if (s.elapsed < 1.9 - 1e-8) assert.ok(s.neon.slingAge >= 0);
      if (s.elapsed > 1.9 + frame) checkIdle(s);
    }
    assert.deepEqual(s.events, stars);
    assert.equal(s.resolve, 60);
    assert.equal(s.boost, 0);
    assert.equal(s.neon.usedAt, -1);
  }
});

test('the light show ignores early taps and expires after 4.2 seconds', () => {
  const s = start();
  play(s, laser, 12);
  step(s, sling, .04);
  assert.equal(s.neon.slingAge, -1);
  play(s, laser, 71);
  assert.ok(s.neon.age > 4.1);
  step(s, idle, .05);
  checkIdle(s);
  assert.deepEqual(s.events, ['laser']);
});

test('a link at .65 seconds pays only on the last star, once per objective', () => {
  const s = start();
  play(s, laser, 13);
  assert.equal(s.neon.age, .65);
  play(s, sling, 21);
  assert.equal(s.neon.linked, true);
  assert.deepEqual(s.events, combo.slice(0, -1));
  assert.equal(s.resolve, 60);
  assert.equal(s.boost, 0);
  step(s, idle, .05);
  assert.deepEqual(s.events.splice(0), combo);
  assert.equal(s.resolve, 70);
  assert.equal(s.boost, 5);
  assert.equal(s.neon.usedAt, 0);
  play(s, idle, 17);
  checkIdle(s);
  const boost = s.boost;
  play(s, laser, 14);
  play(s, sling, 39);
  assert.deepEqual(s.events, ['laser', ...stars]);
  assert.equal(s.resolve, 70);
  assert.ok(Math.abs(s.boost - (boost - 53 * .05)) < 1e-8);
  checkIdle(s);
});

test('a late link finishes the whole animation and caps resolve at 100', () => {
  const s = start();
  s.resolve = 98;
  play(s, laser, 82);
  play(s, sling, 37);
  assert.equal(s.neon.linked, true);
  assert.ok(s.neon.age >= 0 && s.neon.slingAge > 0);
  assert.deepEqual(s.events, combo);
  assert.equal(s.resolve, 100);
  play(s, idle, 2);
  checkIdle(s);
  for (const fresh of [begin(0), begin(1)]) {
    checkIdle(fresh);
    assert.equal(fresh.neon.usedAt, -1);
    assert.equal(fresh.boost, 0);
  }
});

test('timing out before the third star cancels the unearned bonus', () => {
  const s = start();
  play(s, laser, 14);
  s.seconds = 1;
  play(s, sling, 45);
  assert.equal(s.outcome, 'timeout');
  assert.deepEqual(s.events, ['laser', 'sling', 'star1', 'star2', 'lose']);
  assert.equal(s.resolve, 60);
  assert.equal(s.boost, 0);
});

test('the animation leaves walking, pickups and the street simulation unchanged', () => {
  const plain = begin(1), lit = begin(1);
  for (let i = 0; i < 150; i++) {
    const input = { ...idle, y: i < 40 ? 1 : 0 };
    step(plain, input, .05);
    step(lit, i === 0 ? { ...input, neon: 'laser' } : input, .05);
  }
  assert.ok(plain.events.includes('pickup') && plain.events.includes('hit'));
  for (const key of ['player', 'companion', 'pickups', 'gearPickups', 'cheer', 'prints', 'hazards',
    'index', 'progress', 'boost', 'resolve', 'seconds']) {
    assert.deepEqual(lit[key], plain[key], key);
  }
});

test('a rally ending between stars preserves the new objective’s bonus', () => {
  const s = start();
  const { x, z } = s.chapter.stops[0];
  Object.assign(s.player, { x, z });
  for (let i = 0; i < 55; i++) {
    step(s, { ...idle, action: true, neon: i === 0 ? 'laser' : i === 14 ? 'sling' : undefined }, .05);
  }
  assert.equal(s.index, 1);
  assert.equal(s.neon.usedAt, 0);
  assert.equal(s.resolve, 60 + 12 + 10);
  play(s, laser, 14);
  play(s, sling, 39);
  assert.equal(s.neon.usedAt, 1);
  assert.equal(s.events.filter(cue => cue === 'neon').length, 2);
  assert.equal(s.resolve, 92);
});

test('neon, street art and cheers cannot overlap, including simultaneous taps', () => {
  for (const neon of [laser, sling]) {
    for (const other of [{ ...idle, art: 'egg' }, { ...idle, cheer: true }]) {
      for (const [first, next] of [[neon, other], [other, neon], [{ ...neon, ...other }, idle]]) {
        const s = start();
        Object.assign(s.player, { x: s.cheer.x, z: s.cheer.z });
        step(s, idle, .05);
        step(s, first, .05);
        const active = () => [s.neon.age >= 0 || s.neon.slingAge >= 0, !!s.art, s.cheer.age >= 0];
        const initial = active();
        assert.equal(initial.filter(Boolean).length, 1);
        step(s, next, .05);
        assert.deepEqual(active(), initial);
      }
    }
  }
});
