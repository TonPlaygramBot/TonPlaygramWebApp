import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, chapters, goal, pushProgress, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
const units = ['shqiponjat', 'shqiponjat', 'operacionalja', 'operacionalja'];

// Walk the route from spawn, following a lost companion if necessary. Answer
// each beat with a tap and alternate the calls and replies in the finale.
function reachSurrender(s, fps) {
  const stops = s.chapter.stops.length;
  const markers = [], partial = new Set();
  assert.equal(pushProgress(s), 0);
  assert.deepEqual(s.contact.support.map(p => p.unit), units);
  assert.ok(s.contact.support.every(p => !p.visible));
  for (let i = 0; i < 120 * fps && !s.outcome && !s.contact.surrenderTime; i++) {
    const { near, target, stop } = goal(s);
    if (near && !markers[s.index]) {
      const { line, officers, support } = s.contact;
      assert.deepEqual(support.filter(p => p.visible).map(p => p.unit), units.slice(0, s.index * 2));
      for (const p of support) assert.ok([p.x, p.z, p.stride, p.advance].every(Number.isFinite));
      const front = Math.max(...officers.map(p => p.z));
      const previous = markers.at(-1);
      if (previous) {
        assert.ok(line < previous.line, 'the formation moved down the boulevard');
        assert.ok(front < previous.front, 'the front officers actually stepped back');
      }
      markers.push({ line, front });
    }
    const input = near
      ? { ...idle, action: stop.kind === 'chant' ? !s.response : s.clash.window }
      : { ...idle, x: target.x - s.player.x, y: s.player.z - target.z };
    step(s, input, 1 / fps);
    const progress = pushProgress(s);
    assert.ok(progress >= s.index / stops && progress <= (s.index + 1) / stops);
    if (progress > s.index / stops && progress < (s.index + 1) / stops) partial.add(s.index);
  }
  assert.equal(markers.length, stops);
  assert.equal(partial.size, stops, 'each checkpoint has intermediate push progress');
  assert.equal(s.index, stops - 1);
  assert.ok(s.contact.surrenderTime > 0);
  assert.equal(pushProgress(s), 1);
  assert.equal(s.events.filter(e => e === 'surrender').length, 1);
  assert.equal(s.outcome, '');
  assert.ok(!s.events.includes('win'));
  assert.ok(s.events.includes('clashCall'));
}

test('one beat pushes the officers back before the first checkpoint changes', () => {
  const s = begin(0);
  const { x, z } = goal(s).stop;
  Object.assign(s.player, { x, z });
  const { line, officers } = s.contact;
  const initialZ = officers.map(p => p.z);
  for (let i = 0; i < 90 && !s.clash.window; i++) step(s, idle, 1 / 60);
  assert.equal(pushProgress(s), 0);
  assert.equal(s.contact.line, line);
  step(s, { ...idle, action: true }, 1 / 60);
  // Let the transient beat animation settle while staying in the same circle.
  for (let i = 0; i < 45; i++) step(s, idle, 1 / 60);
  assert.equal(s.index, 0);
  assert.ok(pushProgress(s) > 0 && pushProgress(s) < 1 / s.chapter.stops.length);
  assert.ok(s.contact.line < line);
  assert.ok(officers.every((p, i) => p.z < initialZ[i]));
  assert.ok(s.contact.support.every(p => !p.visible));
});

test('all five story routes bring in both units, move the line and show surrender before victory', () => {
  assert.equal(chapters.length, 5);
  for (const stage of chapters.keys()) {
    const s = begin(stage);
    reachSurrender(s, 60);
    const line = s.contact.line;
    let previous = s.contact.surrender, animated = false;
    for (let i = 0; i < 4 * 60 && !s.outcome; i++) {
      step(s, idle, 1 / 60);
      const amount = s.contact.surrender;
      assert.ok(amount >= previous && amount <= 1);
      if (amount > 0 && amount < 1) animated = true;
      if (amount < 1) {
        assert.equal(s.outcome, '');
        assert.ok(!s.events.includes('win'));
      }
      previous = amount;
    }
    assert.ok(animated);
    assert.ok(s.contact.line <= line);
    assert.equal(s.contact.surrender, 1);
    assert.equal(s.outcome, 'win', s.chapter.title);
    assert.equal(pushProgress(s), 1);
    assert.equal(s.events.filter(e => e === 'win').length, 1);
    assert.equal(s.events.at(-1), 'win');
    const result = structuredClone(s);
    step(s, idle, .1);
    assert.deepEqual(s, result);
  }
});

function run(s, seconds) {
  for (let i = 0; i < 60 * seconds; i++) step(s, idle, 1 / 60);
}

function winPush(s) {
  const { x, z } = goal(s).stop;
  Object.assign(s.player, { x, z });
  const index = s.index;
  for (let i = 0; i < 300 && s.index === index; i++) {
    step(s, { ...idle, action: s.clash.window }, 1 / 60);
  }
  assert.equal(s.index, index + 1);
  run(s, 6);
}

test('both support units respond to Turi and can detain a marcher independently of him', () => {
  const route = begin(0);
  route.nextEffect = Infinity;
  for (const index of [0, 1]) {
    winPush(route);
    const actor = route.contact.support[index * 2];
    const id = route.contact.officers.length + index * 2;
    assert.ok(actor.visible);
    assert.equal(actor.unit, units[index * 2]);
    const personal = structuredClone(route);
    Object.assign(personal.player, { x: actor.x, z: actor.z + 1.8 });
    run(personal, 1);
    assert.equal(personal.contact.officer, id);
    assert.ok(personal.contact.support[index * 2].advance > 0);
    assert.ok(personal.contact.distress > 0);
    run(personal, 2);
    assert.equal(personal.outcome, 'arrested');

    const crowd = structuredClone(route);
    Object.assign(crowd.player, { x: actor.x + 2.25, z: actor.z + 2.5 });
    run(crowd, 1.5);
    assert.equal(crowd.contact.attending, id);
    assert.ok(crowd.contact.marcherRisk > 0);
    run(crowd, 2.5);
    assert.equal(crowd.contact.risk, 0);
    assert.equal(crowd.contact.detained, 1);
    assert.equal(crowd.resolve, 94);
    assert.equal(crowd.outcome, '');
  }
});

test('reinforcements strengthen the counterbeat without taking a completed segment away', () => {
  const s = begin(0);
  s.nextEffect = Infinity;
  winPush(s);
  winPush(s);
  const { x, z } = goal(s).target;
  Object.assign(s.player, { x, z });
  const comparison = structuredClone(s);
  for (const p of comparison.contact.support) if (p.unit === 'operacionalja') p.visible = false;
  for (const attempt of [s, comparison]) {
    for (let i = 0; i < 78; i++) step(attempt, { ...idle, action: true }, 1 / 60);
    assert.ok(attempt.clash.counter > 0);
  }
  assert.ok(s.clash.ground < comparison.clash.ground);
  assert.ok(pushProgress(s) > 2 / 3);
  run(s, 5);
  assert.equal(pushProgress(s), 2 / 3);
  assert.equal(s.index, 2);
  assert.equal(s.contact.surrenderTime, 0);
});

test('the earned three-second finish ignores input, countdown and pending damage at different frame rates', () => {
  for (const fps of [30, 60, 120]) {
    const s = begin(0);
    reachSurrender(s, fps);
    const { x, z } = s.player;
    s.seconds = .5 / fps;
    s.resolve = 1;
    s.nextEffect = 0;
    s.hazards.push({ type: 'mist', x, z, age: 0, hit: false });
    const input = { ...idle, y: 1, sprint: true, action: true, art: 'egg' };
    let frames = 0;
    while (!s.outcome && frames < 4 * fps) {
      step(s, input, 1 / fps);
      frames++;
      assert.equal(s.player.x, x);
      assert.equal(s.player.z, z);
      assert.equal(s.seconds, .5 / fps);
      assert.equal(s.resolve, 1);
      assert.equal(s.art, null);
    }
    assert.ok(Math.abs(frames - 3 * fps) <= 1);
    assert.equal(s.outcome, 'win');
    assert.ok(!s.events.includes('lose'));
  }
});

test('retry, timeout and bonus mode cannot inherit a story surrender', () => {
  const original = begin(0);
  reachSurrender(original, 60);
  const frozen = structuredClone(original);
  const retry = begin(0);
  assert.equal(pushProgress(retry), 0);
  assert.equal(retry.contact.surrender, 0);
  assert.ok(!retry.contact.surrenderTime);
  assert.ok(retry.contact.support.every(p => !p.visible));
  retry.seconds = .01;
  step(retry, idle, .02);
  assert.equal(retry.outcome, 'timeout');
  assert.ok(!retry.contact.surrenderTime);
  const bonus = begin(0, true);
  const initial = structuredClone(bonus.contact);
  for (let i = 0; i < 600; i++) step(bonus, { ...idle, y: 1 }, 1 / 60);
  assert.deepEqual(bonus.contact, initial);
  assert.equal(pushProgress(bonus), 0);
  assert.equal(bonus.outcome, '');
  assert.deepEqual(original, frozen);
});
