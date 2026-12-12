import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSessionEffects } from '../webapp/src/games/tiranastreets-november/revolucion/sessionEffects.ts';
import { createWetStreet } from '../webapp/src/games/tiranastreets-november/revolucion/wetStreet.ts';
import { createTrucks, moveTrucks, refillSpan } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

const frame = (hour, weather, event = 'gather', elapsed = 0) => ({
  elapsed, session: {
    hour, weather: event === 'rain' ? 'rain' : weather, config: { weather },
    director: { event, age: elapsed, duration: 6 }
  }
});

test('light and weather share the city clock without changing story mode', () => {
  const fx = createSessionEffects();
  fx.update(frame('day', 'clear'), false);
  const day = fx.presentation;
  assert.equal(day.daylight, 1);
  assert.equal(day.rain, 0);
  assert.equal(fx.group.visible, false);
  fx.update(frame('dusk', 'fog'), false);
  const dusk = fx.presentation;
  assert.ok(dusk.golden > day.golden && dusk.night > day.night);
  assert.ok(dusk.fog > day.fog);
  assert.equal(fx.group.visible, true);
  assert.equal(fx.group.children[0].visible, false);
  fx.update(frame('night', 'rain'), false);
  assert.equal(fx.presentation.night, 1);
  assert.ok(fx.presentation.rain > 0 && fx.presentation.wetness > 0);
  assert.equal(fx.group.children[0].visible, true);
  fx.update({ elapsed: 0, session: null }, false);
  assert.equal(fx.presentation, undefined);
  assert.equal(fx.group.visible, false);
  fx.dispose();
});

test('director rain is reversible and reduced motion leaves static wet surfaces', () => {
  const fx = createSessionEffects();
  const [pools, fog] = fx.group.children;
  const clock = pools.material.uniforms.time;
  fx.update(frame('dusk', 'clear', 'rain', .425), false);
  const drizzle = fx.presentation.rain;
  assert.ok(drizzle > 0 && drizzle < 1);
  fx.update(frame('dusk', 'clear', 'rain', 5.4), false);
  assert.ok(Math.abs(fx.presentation.rain - drizzle) < 1e-9);
  fx.update(frame('dusk', 'clear', 'rain', 3.125), false);
  assert.ok(fx.presentation.rain > drizzle);
  assert.equal(clock.value, 3.125);
  assert.equal(fog.material.uniforms.time, clock);
  fx.update(frame('dusk', 'clear', 'rain', 3.125), false);
  assert.equal(clock.value, 3.125);
  fx.update(frame('dusk', 'clear', 'rain', 5), true);
  assert.equal(fx.presentation.rain, 0);
  assert.equal(fx.presentation.wetness, 1);
  assert.equal(fx.group.visible && pools.visible, true);
  assert.equal(clock.value, 0);
  fx.update(frame('dusk', 'clear', 'march', 6), false);
  assert.equal(fx.presentation.wetness, 0);
  assert.equal(fx.group.visible, false);
  fx.dispose();
});

test('weather pools keep static buffers and dispose each shared resource once', () => {
  const fx = createSessionEffects();
  const [pools, fog] = fx.group.children;
  assert.equal(pools.geometry, fog.geometry);
  assert.equal(pools.material.uniforms.grain.value, fog.material.uniforms.grain.value);
  const initial = pools.instanceMatrix.array.slice();
  for (let i = 0; i < 100; i++) fx.update(frame('night', 'rain', 'march', i / 30), false);
  assert.deepEqual(pools.instanceMatrix.array, initial);
  const disposals = [];
  for (const resource of [pools, fog, pools.geometry, pools.material, fog.material, pools.material.uniforms.grain.value])
    resource.addEventListener('dispose', () => disposals.push(resource));
  fx.dispose();
  assert.equal(disposals.length, 6);
  assert.equal(new Set(disposals).size, 6);
  assert.equal(fx.group.children.length, 0);
});

test('suspension travel span matches refill path, including the shorter final street', () => {
  for (let stage = 0; stage < 5; stage++) {
    const trucks = createTrucks(stage);
    for (const t of trucks) t.state = 'leaving';
    moveTrucks(trucks, 2);
    for (const t of trucks) assert.equal(t.homeZ - t.z, refillSpan(t) / 2);
    moveTrucks(trucks, 2);
    for (const t of trucks) {
      assert.equal(t.homeZ - t.z, refillSpan(t));
      assert.ok(t.z >= -68);
    }
  }
});

test('wet paving reflects tail lights and stops reflecting lamps when the truck is offline', () => {
  const fx = createSessionEffects();
  const surface = createWetStreet(fx.group, false);
  const { uniforms } = fx.group.getObjectByName('Street · wet paving').material;
  surface.update(1.25, false, 1, true, .94);
  assert.equal(uniforms.time.value, 1.25);
  assert.equal(uniforms.brake.value, .94);
  assert.equal(uniforms.lit.value, 1);
  assert.equal(uniforms.night.value, 1);
  surface.update(1.5, true, .6, false);
  assert.equal(uniforms.time.value, 0);
  assert.equal(uniforms.brake.value, 0);
  assert.equal(uniforms.lit.value, 0);
  assert.equal(uniforms.night.value, .6);
  surface.dispose();
  assert.equal(fx.group.getObjectByName('Street · wet paving'), undefined);
  fx.dispose();
});
