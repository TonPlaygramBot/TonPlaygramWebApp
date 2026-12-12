import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { burstTime, paintLimit, slingDuration } from '../webapp/src/games/tiranastreets-november/revolucion/neon.mjs';

const idle = { x: 0, y: 0, sprint: false, action: false };
const laser = { ...idle, neon: 'laser' };
const sling = { ...idle, neon: 'sling' };
const combo = ['laser', 'neon'];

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

test('one press makes one paint mark without a bonus at different frame rates', () => {
  for (const frame of [1 / 60, .13]) {
    const s = start();
    for (let i = 0; i * frame < 2.2; i++) {
      step(s, [sling, laser, sling][i] ?? idle, frame);
      assert.equal(s.events.length, Number(s.elapsed >= burstTime));
      if (s.elapsed < slingDuration - 1e-8) assert.ok(s.neon.slingAge >= 0);
      if (s.elapsed > slingDuration + frame) checkIdle(s);
    }
    assert.deepEqual(s.events, ['paint']);
    assert.deepEqual(s.neon.marks, [{u: .5, v: .5, id: 0}]);
    assert.equal(s.resolve, 60);
    assert.equal(s.boost, 0);
    assert.equal(s.neon.usedAt, -1);
  }
});

test('the release position stays on the poster through dragging, repeat taps and camera changes', () => {
  const s = start();
  s.view.held = 'sling';
  play(s, sling, 20);
  assert.equal(s.neon.marks.length, 0);
  // A drag can finish between two simulation frames.
  Object.assign(s.view, { yaw: 1.35, pitch: -.44, held: undefined });
  step(s, idle, .05);
  Object.assign(s.view, { yaw: -.8, pitch: .25 });
  play(s, idle, 8);
  assert.deepEqual(s.neon.marks, [{ id: 0, u: .91, v: .84 }]);
  play(s, sling, 10);
  assert.deepEqual(s.neon.marks[1], { id: 1, u: .09, v: .25 });
  s.view.enabled = false;
  play(s, sling, 12);
  assert.deepEqual(s.events, ['paint', 'paint', 'paint']);
  assert.equal(s.neon.marks[2].id, 2);
  assert.deepEqual(s.neon.marks[0], { id: 0, u: .91, v: .84 });
});

test('the mural keeps bounded history and one light show cannot pay a second time', () => {
  const s = start();
  play(s, laser, 15);
  for (let i = 0; i < paintLimit + 3; i++) play(s, sling, 14);
  assert.equal(s.neon.total, paintLimit + 3);
  assert.equal(s.neon.marks.length, paintLimit);
  assert.deepEqual(s.neon.marks.map(p => p.id), Array.from({ length: paintLimit }, (_, i) => i + 3));
  assert.equal(s.events.filter(cue => cue === 'neon').length, 1);
  assert.equal(s.resolve, 70);
  assert.equal(start().neon.marks.length, 0);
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

test('a link at .65 seconds pays only on the paint splash, once per objective', () => {
  const s = start();
  play(s, laser, 13);
  assert.equal(s.neon.age, .65);
  play(s, sling, 7);
  assert.equal(s.neon.linked, true);
  assert.deepEqual(s.events, combo.slice(0, -1));
  assert.equal(s.resolve, 60);
  assert.equal(s.boost, 0);
  step(s, idle, .05);
  assert.deepEqual(s.events.splice(0), combo);
  assert.equal(s.resolve, 70);
  assert.equal(s.boost, 5);
  assert.equal(s.neon.usedAt, 0);
  play(s, idle, 20);
  checkIdle(s);
  const boost = s.boost;
  play(s, laser, 14);
  play(s, sling, 39);
  assert.deepEqual(s.events, ['laser', 'paint']);
  assert.equal(s.resolve, 70);
  assert.ok(Math.abs(s.boost - (boost - 53 * .05)) < 1e-8);
  checkIdle(s);
});

test('a late link finishes the whole animation and caps resolve at 100', () => {
  const s = start();
  s.resolve = 98;
  play(s, laser, 82);
  play(s, sling, 26);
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

test('timing out before a splash cancels the unearned bonus', () => {
  const s = start();
  play(s, laser, 14);
  s.seconds = .24;
  play(s, sling, 45);
  assert.equal(s.outcome, 'timeout');
  assert.deepEqual(s.events, ['laser', 'lose']);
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

test('a rally ending during a paint display preserves the new objective’s bonus', () => {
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
