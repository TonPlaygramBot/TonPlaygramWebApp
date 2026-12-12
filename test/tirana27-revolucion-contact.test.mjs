import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, chapters, goal, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { arrestTime, marcherTime, warningTime } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
const forward = { ...idle, y: 1 };
const back = { ...idle, y: -1 };
const count = (s, cue) => s.events.filter(e => e === cue).length;

function start(stage = 0) {
  const s = begin(stage);
  s.nextEffect = Infinity;
  return s;
}

function run(s, input, seconds, fps = 60) {
  for (let i = 0; i < Math.round(seconds * fps); i++) step(s, input, 1 / fps);
}

function approach(s, reached, fps = 60) {
  for (let i = 0; i < 10 * fps && !reached(); i++) step(s, forward, 1 / fps);
  assert.ok(reached(), 'expected contact state at ' + fps + ' fps');
}

test('walking from spawn gives a warning and one distress cue before arrest at every frame rate', () => {
  for (const fps of [30, 60, 120]) {
    const s = start(), c = s.contact;
    approach(s, () => c.risk > 0, fps);
    const entered = s.elapsed - 1 / fps;
    assert.ok(c.officer >= 0);
    approach(s, () => c.warned, fps);
    // Turi and the front marcher reach the line almost simultaneously.
    assert.equal(count(s, 'lineWarning'), 1);
    assert.equal(c.distress, 0);
    assert.equal(c.stung, false);
    approach(s, () => c.stung, fps);
    assert.ok(Math.abs(s.elapsed - entered - warningTime) <= 1 / fps + 1e-8);
    assert.equal(c.distress, 1);
    assert.ok(s.stagger > 0);
    assert.equal(s.outcome, '');
    approach(s, () => !!s.outcome, fps);
    assert.ok(Math.abs(s.elapsed - entered - arrestTime) <= 1 / fps + 1e-8);
    assert.equal(s.outcome, 'arrested');
    assert.equal(c.risk, 1);
    assert.equal(count(s, 'lineWarning'), 1);
    assert.equal(count(s, 'disoriented'), 1);
    assert.equal(count(s, 'lose'), 1);
    assert.equal(s.events.at(-1), 'lose');
    const end = structuredClone(s);
    run(s, back, 1, fps);
    assert.deepEqual(s, end);
  }
});

test('backing away before or after disorientation clears risk and re-arms a new encounter', () => {
  for (const cue of ['warned', 'stung']) {
    const s = start(), c = s.contact;
    approach(s, () => c[cue]);
    run(s, back, 3);
    assert.equal(c.officer, -1);
    assert.equal(c.risk, 0);
    assert.equal(c.distress, 0);
    assert.equal(c.warned, false);
    assert.equal(c.stung, false);
    assert.equal(c.detained, 0);
    assert.equal(s.outcome, '');
    const previous = cue === 'warned' ? 0 : 1;
    assert.equal(count(s, 'disoriented'), previous);
    approach(s, () => c.stung);
    assert.equal(count(s, 'disoriented'), previous + 1);
  }
});

test('a cloned encounter plays out identically and a fresh attempt has no lingering risk', () => {
  const s = start();
  const initial = structuredClone(s.contact);
  approach(s, () => s.contact.stung);
  const copy = structuredClone(s);
  run(s, forward, 3);
  run(copy, forward, 3);
  assert.equal(s.outcome, 'arrested');
  assert.deepEqual(copy, s);
  const retry = begin(0);
  assert.deepEqual(retry.contact, initial);
  assert.equal(retry.outcome, '');
  assert.equal(retry.resolve, 100);
  assert.deepEqual(retry.events, []);
});

test('a front marcher can be warned, detained and removed without arresting Turi', () => {
  for (const fps of [30, 60, 120]) {
    const s = start(), c = s.contact;
    let entered, candidate;
    // Walk to the stop and ease off the stick to account for inertia.
    for (let i = 0; i < 9 * fps && !c.detained; i++) {
      step(s, { ...idle, y: Math.min(1, s.player.z + 15.7) }, 1 / fps);
      assert.equal(c.risk, 0);
      if (c.marcherRisk > 0 && entered === undefined) {
        entered = s.elapsed - 1 / fps;
        candidate = c.followers[c.marcherIndex];
        assert.ok(candidate.visible && !candidate.held);
        assert.ok(c.attending >= 0);
      }
    }
    assert.ok(Math.abs(s.player.z + 15.7) < .01);
    assert.equal(c.detained, 1);
    assert.ok(Math.abs(s.elapsed - entered - marcherTime) <= 1 / fps + 1e-8);
    assert.deepEqual(s.events.filter(e => e !== 'pickup'), ['lineWarning', 'marcherHeld']);
    assert.ok(candidate.held && candidate.visible && candidate.exit > 0);
    assert.equal(c.marcherIndex, -1);
    assert.equal(c.attending, -1);
    assert.equal(c.marcherRisk, 0);
    assert.ok(c.recovery > 0);
    assert.equal(s.resolve, 94);
    run(s, idle, 2, fps);
    assert.equal(candidate.visible, false);
    assert.equal(candidate.exit, 0);
    assert.equal(count(s, 'marcherHeld'), 1);
    assert.equal(s.resolve, 94);
    assert.equal(s.outcome, '');
  }
});

test('the first objective in each chapter and the bonus route are safe from incidental contact', () => {
  for (const stage of chapters.keys()) {
    const s = start(stage);
    const { x, z } = goal(s).stop;
    Object.assign(s.player, { x, z });
    if (s.companion) Object.assign(s.companion, { x, z });
    assert.ok(goal(s).near);
    run(s, idle, 8);
    assert.equal(s.contact.risk, 0);
    assert.equal(s.contact.detained, 0);
    assert.equal(count(s, 'lineWarning'), 0);
    assert.equal(s.outcome, '');
  }
  const bonus = begin(0, true);
  const initial = structuredClone(bonus.contact);
  run(bonus, forward, 8);
  assert.deepEqual(bonus.contact, initial);
  assert.deepEqual(bonus.events, []);
});

test('one officer steps forward, returns to the row and the marcher can rejoin unhurt', () => {
  const s = start(), c = s.contact;
  run(s, forward, 3.75);
  run(s, idle, 1.25);
  const i = c.marcherIndex, officer = c.officers[c.attending];
  assert.ok(i >= 0 && c.marcherRisk > .3 && !c.risk);
  assert.ok(officer.advance > .25);
  run(s, back, 1.9);
  assert.equal(c.marcherIndex, -1);
  assert.equal(c.marcherRisk, 0);
  assert.equal(officer.advance, 0);
  assert.equal(c.followers[i].held, false);
  assert.equal(c.detained, 0);
  assert.equal(s.resolve, 100);
});

test('existing eyewear bonuses shorten the visual cue without changing the arrest clock', () => {
  const s = start();
  approach(s, () => s.contact.stung);
  const uncovered = structuredClone(s);
  uncovered.equipped.goggles = false;
  const helmet = structuredClone(uncovered);
  helmet.equipped.motorbike = true;
  assert.ok(s.equipped.goggles);
  for (const runState of [s, uncovered, helmet]) run(runState, idle, .65);
  assert.equal(s.contact.distress, 0);
  assert.equal(helmet.contact.distress, 0);
  assert.ok(uncovered.contact.distress > 0);
  assert.equal(uncovered.contact.risk, s.contact.risk);
  assert.equal(helmet.contact.risk, s.contact.risk);
});
