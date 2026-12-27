import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { PoolRoyalPocketLights } from '../webapp/src/pages/Games/shared/poolRoyalPocketLights.ts';
import {
  createReplayHighlights,
  prepareReplayTrail,
  replayTime
} from '../webapp/src/pages/Games/shared/billiardReplay.js';

test('Replay easing preserves duration, contact and forward movement even near either endpoint', () => {
  for (const focus of [0, 63, 510, 1200, 1940, 2000]) {
    assert.equal(replayTime(-2, 2000, focus), 0);
    assert.equal(replayTime(2100, 2000, focus), 2000);
    assert.equal(replayTime(focus, 2000, focus), focus);
    let previous = 0;
    for (let t = 1; t <= 2000; t++) {
      const next = replayTime(t, 2000, focus);
      assert.ok(next > previous && next - previous < 1.2);
      previous = next;
    }
  }
  assert.ok(replayTime(1001, 2000, 1000) - 1000 < 0.5);
  assert.equal(replayTime(460, 2000, undefined), 460);
});

const centers = [new T.Vector2(-20, -40), new T.Vector2(20, 40)];
const ball = (id, x, y, active = true) => ({ id, pos: { x, y }, active });
const frames = [
  { t: 0, balls: [ball(1, 0, 0), ball('cue', 0, -4), ball(2, 0, 0, false)] },
  { t: 125, balls: [ball(1, -1, -2), ball('cue', 0, -2), ball(2, 0, 0, false)] },
  { t: 500, balls: [ball(1, -19, -40, false), ball('cue', 19, 38), ball(2, 0, 0, false)] },
  { t: 620, balls: [ball(1, -19, -40, false), ball('cue', 20, 40, false)] }
];

test('A multi-pot replay fires each pocket once, colors a scratch and survives skipped frames', () => {
  const scene = new T.Scene();
  const lights = new PoolRoyalPocketLights(scene, { radius: 1, clothY: 0, popupY: 3.4 });
  const update = createReplayHighlights(frames, centers, 1, false);
  update(490, 1000, 400, lights);
  assert.ok(lights.halos.every(halo => !halo.visible));
  update(700, 1000, 610, lights);
  update(750, 1000, 710, lights);
  assert.deepEqual(lights.halos.slice(0, 2).map(halo => halo.visible), [true, true]);
  assert.deepEqual(lights.halos.slice(0, 2).map(halo => halo.material.uniforms.glowColor.value.getHex()), [0xffd67a, 0xff695c]);
  const wave = lights.halos[0].material.uniforms.wave.value;
  update(800, 1000, 880, lights);
  assert.ok(lights.halos[0].material.uniforms.wave.value > wave);
  lights.clear();
  assert.ok(lights.halos.every(halo => !halo.visible));
  assert.ok(lights.lights.every(light => light.intensity === 0));
  lights.dispose();
});

test('Reduced motion keeps the shot clock linear, with a static lip and correct foul color', (t) => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  t.after(() => prior ? Object.defineProperty(globalThis, 'matchMedia', prior) : delete globalThis.matchMedia);
  const lights = new PoolRoyalPocketLights(new T.Scene(), { radius: 1, clothY: 0, popupY: 3.4 });
  const update = createReplayHighlights(frames, centers, 1, true);
  assert.equal(update(475, 1000, 475, lights), 475);
  update(501, 1000, 501, lights);
  update(605, 1000, 605, lights);
  const { wave, glowColor } = lights.halos[0].material.uniforms;
  assert.equal(wave.value, 1);
  assert.equal(glowColor.value.getHex(), 0xff695c);
  lights.dispose();
});

test('Replay tail interpolates the head, fades to nothing and reuses fixed GPU attributes', () => {
  const line = new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length: 96}, () => new T.Vector3())));
  const update = prepareReplayTrail(line, 3);
  const { position, color } = line.geometry.attributes;
  const path = Array.from({ length: 150 }, (_, i) => ({ t: i * 10, pos: new T.Vector3(i, 0, 1) }));
  update(path, 1325);
  assert.equal(line.visible, true);
  assert.equal(position.getX(0), 132.5);
  assert.equal(position.getY(0), 3);
  assert.ok(color.getW(0) > color.getW(20));
  assert.ok(line.geometry.drawRange.count < 60);
  update(path, 2200);
  assert.equal(line.visible, false);
  update(path, 70);
  assert.equal(position.getX(0), 7);
  assert.equal(line.geometry.attributes.position, position);
  assert.equal(line.geometry.attributes.color, color);
  line.geometry.dispose();
  line.material.dispose();
});
