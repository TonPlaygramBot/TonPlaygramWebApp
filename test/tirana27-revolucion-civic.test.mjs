import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, chapters, goal, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { artDuration, paintTime } from '../webapp/src/games/tiranastreets-november/revolucion/artActions.mjs';
import { civicPanel, civicTask } from '../webapp/src/games/tiranastreets-november/revolucion/civicMission.mjs';

const idle = { x: 0, y: 0, sprint: false, action: false };
const dt = 1 / 60;

function run(s, seconds, input = idle) {
  for (let i = 0; i < Math.round(seconds / dt); i++) step(s, input, dt);
}

function print(s, art) {
  step(s, { ...idle, art }, dt);
  run(s, artDuration(art));
}

function walkToStop(s) {
  for (let frame = 0; frame < 10 / dt && !goal(s).near; frame++) {
    const { x, z } = goal(s).target;
    step(s, { ...idle, x: x - s.player.x, y: s.player.z - z }, dt);
  }
  assert.equal(goal(s).near, true, goal(s).label);
}

function paintFive(first, last) {
  const s = begin(1, true);
  const colors = [first, 'egg', 'tomato', 'flour', last];
  assert.equal(s.chapter.stops.length, 5);
  assert.equal(s.companion, null);
  for (const [index, kind] of colors.entries()) {
    assert.equal(s.index, index);
    walkToStop(s);
    assert.equal(s.civic.secondAge >= 0, index === 4);
    if (index > 0 && index < 4) run(s, 1.25, { ...idle, action: true });
    print(s, kind);
  }
  assert.deepEqual(s.civic.colors, colors);
  return s;
}

test('both opening and closing print choices work on foot, with one cue per print', () => {
  for (const [first, last] of [['egg', 'tomato'], ['tomato', 'egg']]) {
    const s = paintFive(first, last);
    assert.equal(s.outcome, '');
    print(s, last);
    assert.equal(s.outcome, '', 'the last pavement tile still needs flour');
    print(s, 'flour');
    assert.equal(s.outcome, 'win');
    assert.equal(s.events.at(-1), 'win');
    assert.deepEqual(s.hazards, []);
    assert.equal(s.resolve, 100);
    assert.deepEqual(s.civic.colors, [first, 'egg', 'tomato', 'flour', last]);
    assert.deepEqual(s.events.filter(e => ['egg', 'tomato', 'flour'].includes(e)), [...s.civic.colors, 'flour']);
    assert.equal(s.events.filter(e => e === 'rally').length, 3);
    assert.equal(s.events.filter(e => e === 'win').length, 1);
  }
});

test('the last flour layer freezes the timer on landing, before the ending animation', () => {
  const s = paintFive('egg', 'tomato');
  s.seconds = paintTime + .25;
  step(s, { ...idle, art: 'flour' }, dt);
  run(s, paintTime);
  assert.ok(s.civic.elapsedAtFinish > 0);
  const remaining = s.seconds;
  assert.ok(remaining > 0 && remaining < .25);
  run(s, 1);
  assert.equal(s.outcome, '');
  assert.equal(s.seconds, remaining);
  assert.equal(civicTask(s).percent, 100);
  run(s, .15);
  assert.equal(s.outcome, 'win');
  assert.equal(s.seconds, remaining);
  assert.equal(s.events.includes('lose'), false);
  assert.deepEqual(begin(1, true).civic.colors, []);
});

test('a print must start within the marker and only scores when it lands', () => {
  const s = begin(1, true);
  assert.equal(goal(s).near, false);
  step(s, { ...idle, art: 'egg' }, dt);
  const { x, z } = goal(s).stop;
  Object.assign(s.player, { x, z });
  run(s, 2);
  assert.equal(s.index, 0);
  print(s, 'flour');
  assert.equal(s.index, 0);
  step(s, { ...idle, art: 'tomato' }, dt);
  const before = Math.floor(paintTime / dt) - 1;
  run(s, before * dt, { ...idle, y: 1 });
  assert.equal(goal(s).near, false);
  assert.deepEqual(s.civic.printAt, civicPanel(0), 'walking away must not move the stencil');
  assert.ok(s.art.age < paintTime);
  assert.equal(s.index, 0);
  step(s, idle, dt);
  assert.equal(s.index, 1);
  run(s, 1);
  assert.equal(s.index, 1);
});

test('the café needs both the interview and the right pavement print, in order', () => {
  const s = begin(1, true);
  walkToStop(s);
  print(s, 'tomato');
  walkToStop(s);
  run(s, .5, { ...idle, action: true });
  print(s, 'egg');
  assert.equal(s.index, 1);
  run(s, 1.25, { ...idle, action: true });
  print(s, 'tomato');
  assert.equal(s.index, 1);
  print(s, 'egg');
  assert.equal(s.index, 2);
});

test('the pedestrian corridor keeps the player separate from both sets of scenery', () => {
  const s = begin(1, true);
  for (const x of [-1, 1]) {
    run(s, 3, { ...idle, x, sprint: true });
    assert.equal(s.player.x, x < 0 ? -4.6 : 3.3);
  }
});

test('timeout freezes an unfinished print, retry starts fresh and Era’s chapter remains separate', () => {
  const s = begin(1, true);
  walkToStop(s);
  s.seconds = paintTime / 2;
  print(s, 'egg');
  assert.equal(s.outcome, 'timeout');
  assert.equal(s.index, 0);
  assert.equal(s.events.includes('egg'), false);
  const end = structuredClone(s);
  run(s, 1, { ...idle, y: 1, action: true });
  assert.deepEqual(s, end);
  const fresh = begin(1, true);
  assert.equal(fresh.seconds, fresh.chapter.seconds);
  assert.equal(fresh.outcome, '');
  assert.equal(fresh.art, null);
  assert.equal(fresh.elapsed, 0);
  assert.deepEqual(fresh.events, []);
  assert.equal(chapters.length, 5);
  const story = begin(1);
  assert.equal(story.chapter, chapters[1]);
  assert.notEqual(story.chapter, fresh.chapter);
  assert.ok(story.companion);
});
