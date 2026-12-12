import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, chapters, goal, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { startClash, winningGround } from '../webapp/src/games/tiranastreets-november/revolucion/clash.mjs';

function atMarker(stage = 0, bonus = false, index = 0) {
  const s = begin(stage, bonus);
  s.nextEffect = Infinity;
  s.index = index;
  const { x, z } = s.chapter.stops[index];
  Object.assign(s.player, { x, z });
  if (s.companion) Object.assign(s.companion, { x, z });
  assert.ok(goal(s).near);
  return s;
}

function tick(s, action = false, fps = 60, actionTap = false) {
  step(s, { x: 0, y: 0, action, actionTap }, 1 / fps);
}

function finishFirst(s, fps, tapping) {
  for (let frame = 0; !s.index && frame < 9 * fps; frame++) {
    tick(s, !tapping || s.clash.window, fps);
  }
  assert.equal(s.index, 1, s.chapter.title);
  assert.deepEqual(s.clash, startClash());
  return s.events.filter(event => event.startsWith('clash'));
}

test('two on-beat calls beat the counterpush and earn two seconds across all chapters and frame rates', () => {
  for (const fps of [30, 60, 120]) {
    for (let stage = 0; stage < chapters.length; stage++) {
      const s = atMarker(stage);
      assert.deepEqual(finishFirst(s, fps, true), ['clashBeat', 'clashCall', 'clashBeat', 'clashCall']);
      assert.ok(Math.abs(s.seconds + s.elapsed - s.chapter.seconds - 2) < 1e-6);
      assert.match(s.notice, /\+2s/);
      assert.equal(s.events.at(-1), 'objective');
    }
  }
});

test('a continuous hold wins more slowly without a tap bonus, even against the fastest counters', () => {
  for (let stage = 0; stage < chapters.length; stage++) {
    const held = atMarker(stage);
    const taps = atMarker(stage);
    const events = finishFirst(held, 60, false);
    finishFirst(taps, 60, true);
    assert.ok(held.elapsed > taps.elapsed);
    assert.ok(events.includes('clashCounter'));
    assert.ok(!events.includes('clashCall'));
    assert.ok(Math.abs(held.seconds + held.elapsed - held.chapter.seconds) < 1e-6);
  }
});

test('idle players keep their ground and rapid taps score once per drumbeat', () => {
  const s = atMarker();
  for (let i = 0; i < 5 * 60; i++) tick(s);
  assert.equal(s.clash.ground, startClash().ground);
  assert.equal(s.clash.started, false);
  for (let i = 0; !s.clash.window && i < 90; i++) tick(s);
  assert.ok(s.clash.window);
  for (let i = 0; i < 6; i++) tick(s, true, 60, true);
  assert.equal(s.clash.combo, 1);
  assert.equal(s.events.filter(evt => evt === 'clashCall').length, 1);
  assert.ok(s.clash.ground < winningGround);
  assert.equal(s.index, 0);
  s.player.z += 10;
  for (let i = 0; i < 150; i++) tick(s);
  assert.equal(s.clash.active, false);
  assert.equal(s.clash.combo, 0);
  assert.equal(s.clash.phase, 0);
  assert.ok(Math.abs(s.clash.ground - startClash().ground) < .005);
  assert.ok(s.progress > 0);
});

test('losing ground halves the work once, locks the rally briefly, and allows recovery', () => {
  const s = atMarker();
  for (let i = 0; i < 18; i++) tick(s, true);
  const banked = s.progress;
  for (let i = 0; !s.clash.broken && i < 6 * 60; i++) tick(s);
  assert.ok(s.clash.broken > 0);
  assert.equal(s.events.filter(evt => evt === 'clashBreak').length, 1);
  for (let i = 0; i < 45; i++) tick(s, true);
  assert.equal(s.progress, banked / 2);
  finishFirst(s, 60, false);
});

test('final call and response and the mural bonus have their own control loops', () => {
  const final = atMarker(4, false, chapters[4].stops.length - 1);
  const bonus = atMarker(0, true);
  for (let i = 0; i < 90; i++) {
    tick(final, true);
    tick(bonus, true);
  }
  assert.equal(final.response, true);
  assert.deepEqual(final.clash, startClash());
  assert.deepEqual(bonus.clash, startClash());
});

test('timed calls complete the full routes with companions and street events enabled', () => {
  for (const [stage, chapter] of chapters.entries()) {
    const s = begin(stage);
    while (!s.outcome && s.elapsed < 130) {
      const { near, target, stop } = goal(s);
      const dx = target.x - s.player.x, dz = target.z - s.player.z;
      const length = Math.max(1, Math.hypot(dx, dz));
      const action = near && (stop.kind === 'chant' ? !s.response : !s.stagger && s.clash.window);
      step(s, { x: near ? 0 : dx / length, y: near ? 0 : -dz / length, action }, 1 / 60);
    }
    assert.equal(s.outcome, 'win', chapter.title);
    const markers = chapter.stops.filter(stop => stop.kind !== 'chant').length;
    assert.equal(s.events.filter(event => event === 'clashCall').length, markers * 2);
  }
});
