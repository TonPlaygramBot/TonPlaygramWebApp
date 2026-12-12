import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artDuration, burstTimes, paintTime } from '../webapp/src/games/tiranastreets-november/revolucion/artActions.mjs';
import { begin, goal, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { displayKind, look, startView } from '../webapp/src/games/tiranastreets-november/revolucion/firstPerson.mjs';
import { lightDuration, neonBonus, paintReady } from '../webapp/src/games/tiranastreets-november/revolucion/neon.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
const dt = 1 / 60;

function start() {
  const s = begin(0);
  s.nextEffect = Infinity;
  return s;
}

function run(s, seconds, input = idle) {
  for (let i = 0; i < Math.round(seconds / dt); i++) step(s, input, dt);
}

function checkIdle(s) {
  assert.equal(displayKind(s), undefined);
  assert.equal(s.view.held, undefined);
  assert.equal(s.view.yaw, 0);
  assert.equal(s.view.pitch, 0);
}

test('look is bounded, disabled views ignore input and each run has its own bloom poses', () => {
  const s = start();
  assert.deepEqual(s.view, startView());
  assert.equal(s.view.enabled, true);
  look(s.view, 10, -10);
  assert.equal(s.view.yaw, 1.35);
  assert.equal(s.view.pitch, -.44);
  look(s.view, -10, 10);
  assert.equal(s.view.yaw, -1.35);
  assert.equal(s.view.pitch, .44);
  step(s, { ...idle, art: 'fireworks' }, dt);
  assert.equal(s.view.blooms[0].yaw, -1.35);
  assert.deepEqual(start().view, startView());
  s.view.enabled = false;
  step(s, idle, dt);
  look(s.view, .4, -.2);
  assert.equal(s.view.yaw, 0);
  assert.equal(s.view.pitch, 0);
  run(s, artDuration('fireworks'));
  assert.deepEqual(s.events, burstTimes.map(() => 'firework'));
  checkIdle(s);
});

for (const art of ['egg', 'stone', 'fireworks']) {
  test(`holding ${art} pauses its cues while movement and the mission clock continue`, () => {
    const s = start();
    const walk = { ...idle, x: 1 };
    s.view.held = art;
    step(s, { ...walk, art }, dt);
    run(s, .75, walk);
    assert.equal(displayKind(s), art);
    assert.equal(s.art.age, art === 'fireworks' ? .52 : .22);
    const age = s.art.age;
    const { seconds, player: { x } } = s;
    look(s.view, .37, -.1);
    run(s, .5, walk);
    assert.ok(s.player.x > x);
    assert.ok(Math.abs(seconds - s.seconds - .5) < 1e-8);
    assert.equal(s.art.age, age);
    assert.equal(s.view.yaw, .37);
    assert.deepEqual(s.events, []);
    // The key-up handler clears the hold without submitting a second request.
    s.view.held = undefined;
    step(s, idle, dt);
    assert.ok(s.art.age > age);
    run(s, artDuration(art));
    assert.deepEqual(s.events, art === 'fireworks' ? burstTimes.map(() => 'firework') : ['toss', art]);
    checkIdle(s);
  });
}

test('each flower keeps the view captured on its own beat as the next ones turn', () => {
  const s = start();
  step(s, { ...idle, art: 'fireworks' }, dt);
  const lit = [];
  for (const beat of burstTimes) {
    look(s.view, .18, -.06);
    const pose = { yaw: s.view.yaw, pitch: s.view.pitch };
    step(s, idle, beat - s.art.age + .01);
    lit.push(pose);
    assert.equal(s.events.length, lit.length);
    assert.deepEqual(s.view.blooms.slice(0, lit.length), lit);
    for (const future of s.view.blooms.slice(lit.length)) assert.deepEqual(future, pose);
  }
  look(s.view, -1, .5);
  step(s, idle, dt);
  assert.deepEqual(s.view.blooms, lit);
  run(s, 2);
  checkIdle(s);
  step(s, { ...idle, art: 'fireworks' }, dt);
  assert.deepEqual(s.view.blooms, startView().blooms);
});

test('only the Story skyline pans across the seam in both directions and retains all nine sectors', () => {
  const s = start();
  s.view.held = 'fireworks';
  step(s, {...idle, art:'fireworks'}, dt);
  run(s, .6);
  assert.equal(s.art.age, .52);
  assert.equal(s.view.blooms.length, 9);
  look(s.view, 5*Math.PI+.1, .3);
  assert.ok(Math.abs(s.view.yaw-(-Math.PI+.1)) < 1e-10);
  s.view.held = undefined;
  run(s, .2);
  const first = {...s.view.blooms[0]};
  look(s.view, -.2, .21);
  assert.ok(Math.abs(s.view.yaw-(Math.PI-.1)) < 1e-10);
  assert.equal(s.view.pitch,.44);
  run(s, .5);
  assert.deepEqual(s.view.blooms[0], first);
  assert.equal(s.view.blooms[1].yaw, s.view.yaw);
  run(s, artDuration('fireworks'));
  checkIdle(s);
  step(s, {...idle, art:'egg'}, dt);
  look(s.view, Math.PI, -.5);
  assert.equal(s.view.yaw, 1.35);
  assert.equal(s.view.pitch, -.44);
});

test('stone display bases alternate once per exhibit and stay fixed during the hold and reveal', () => {
  const s = start();
  for (const surface of ['plastic', 'metal', 'plastic']) {
    s.view.held = 'stone';
    step(s, { ...idle, art: 'stone' }, dt);
    assert.equal(s.view.surface, surface);
    run(s, 1);
    assert.equal(s.view.surface, surface);
    s.view.held = undefined;
    run(s, paintTime);
    assert.equal(s.events.at(-1), 'stone');
    assert.equal(s.view.surface, surface);
    run(s, artDuration('stone'));
    checkIdle(s);
  }
});

test('holding Ink keeps the link past the light show and rewards one finale without a display camera', () => {
  const s = start();
  s.resolve = 52;
  step(s, { ...idle, neon: 'laser' }, paintReady);
  assert.equal(displayKind(s), undefined);
  commandArcade(s, {type:'select',kind:'ink'});
  commandArcade(s, {type:'down'});
  commandArcade(s, {type:'aim',x:-.31,y:-.6});
  run(s, lightDuration + .1);
  assert.equal(displayKind(s), undefined);
  assert.equal(s.neon.linkedAt, 0);
  assert.equal(s.duel.player.action.charge, 1);
  assert.equal(s.duel.pitch, -.645);
  assert.deepEqual(s.events, ['laser']);
  assert.equal(s.resolve, 52);
  assert.equal(s.duel.effects.length,0);
  commandArcade(s, {type:'up'});
  run(s, 1.25);
  assert.deepEqual(s.events, ['laser', 'neon']);
  assert.equal(s.resolve, 52 + neonBonus.resolve);
  checkIdle(s);
});

test('a bonus mural waits for release, and an invalid ingredient clears the hold', () => {
  const s = begin(1, true);
  const { x, z } = goal(s).stop;
  Object.assign(s.player, { x, z });
  s.view.held = 'flour';
  step(s, { ...idle, art: 'flour' }, dt);
  checkIdle(s);
  s.view.held = 'egg';
  step(s, { ...idle, art: 'egg' }, dt);
  run(s, 2);
  assert.equal(s.index, 0);
  assert.deepEqual(s.civic.colors, []);
  assert.equal(s.civic.printing, true);
  s.view.held = undefined;
  run(s, 2);
  assert.deepEqual(s.events, ['toss', 'egg', 'objective']);
  assert.deepEqual(s.civic.colors, ['egg']);
  assert.equal(s.index, 1);
  checkIdle(s);
});
