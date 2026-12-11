import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, chapters, distance, effects, radius, slipDuration, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { fountainFrame, fountainPoint } from '../webapp/src/games/tiranastreets-november/revolucion/fountain.mjs';
import { keepInLane, parkingFor } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';

function checkFrame({ head, tail, splash }) {
  assert.ok([head, tail, splash].every(v => Number.isFinite(v) && v >= 0 && v <= 1));
  assert.ok(head >= tail);
}

const still = { x: 0, y: 0, action: false, sprint: false };

test('a wet step makes one splash and the ripples stay behind as Turi recovers', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const s = begin(0);
    s.hazards.push({ type: 'water', x: 0, z: 0, age: -.08, hit: false });
    step(s, still, dt);
    assert.equal(s.slip.age, -1);
    for (let i = 0; i < 12 && s.slip.age < 0; i++) step(s, still, dt);
    assert.deepEqual(s.slip, { x: 0, z: 0, age: 0 });
    for (let i = 0; i < Math.round(.3 / dt); i++) step(s, still, dt);
    assert.ok(Math.abs(s.slip.age - .3) < 1e-6);
    assert.ok(s.player.z > s.slip.z && s.hazards[0].z > s.slip.z);
    for (let i = 0; i < Math.ceil(slipDuration / dt); i++) step(s, still, dt);
    assert.equal(s.slip.age, -1);
    assert.equal(s.resolve, 100 - effects.water.damage);
    assert.deepEqual(s.events, ['splash', 'hit']);
    assert.equal(begin(0).slip.age, -1);
  }
});

test('a non-water effect and a bonus run never play the wet step', () => {
  const s = begin(0);
  s.hazards.push({ type: 'mist', x: 0, z: 0, age: 0, hit: false });
  step(s, still, .01);
  assert.equal(s.slip.age, -1);
  assert.deepEqual(s.events, ['hit']);
  const bonus = begin(1, true);
  for (let i = 0; i < 720; i++) step(bonus, still, 1 / 60);
  assert.equal(bonus.slip.age, -1);
  assert.deepEqual(bonus.events, []);
});

for (const model of ['white', 'black']) {
  const black = model === 'black';
  test(`${model} fountain emerges, splashes and drains over a repeating five-second cycle`, () => {
    const frames = Array.from({ length: 300 }, (_, i) => {
      const time = (i + .5) / 60;
      const frame = fountainFrame(time, false, black);
      checkFrame(frame);
      const repeated = fountainFrame(time + 5, false, black);
      for (const key of ['head', 'tail', 'splash']) {
        assert.ok(Math.abs(frame[key] - repeated[key]) < 1e-8, key);
      }
      return frame;
    });
    // Start at the emergence, regardless of the two decorations' phase offsets.
    const start = frames.findIndex(f => f.head > 0 && f.head < 1 && f.tail === 0);
    assert.ok(start >= 0);
    const cycle = [...frames.slice(start), ...frames.slice(0, start)];
    const ground = cycle.findIndex(f => f.head === 1);
    const splash = cycle.findIndex(f => f.splash > 0);
    const drain = cycle.findIndex(f => f.tail > 0 && f.tail < f.head);
    assert.ok(ground > 0 && splash >= ground && splash <= ground + 1 && drain > splash);
    const ending = cycle.slice(drain);
    assert.ok(ending.some((f, i) => i > 0 && f.splash > 0 && f.splash < ending[i - 1].splash));
    assert.ok(ending.some(f => f.head === f.tail && f.splash === 0));
  });

  test(`${model} fountain stays still with reduced motion`, () => {
    const still = fountainFrame(0, true, black);
    checkFrame(still);
    for (const time of [.1, .7, 2.8, 4.95, 5, 67.25]) {
      assert.deepEqual(fountainFrame(time, true, black), still);
    }
  });
}

test('the decorative water stays outside the playable street and clear of mission markers', () => {
  for (const [stage, chapter] of chapters.entries()) {
    const state = begin(stage);
    const pickups = [...state.pickups, ...state.gearPickups, state.cheer];
    for (const truck of parkingFor(stage)) {
      const black = truck.model === 'black', side = Math.sign(truck.x);
      const cos = Math.cos(truck.yaw), sin = Math.sin(truck.yaw);
      const start = fountainPoint(0, side, black);
      assert.ok(Math.abs(start.x) < 1e-8 && start.y > 2);
      for (let i = 0; i <= 100; i++) {
        const { x, y, z } = fountainPoint(i / 100, side, black);
        assert.ok([x, y, z].every(Number.isFinite) && y >= 0);
        const point = { x: truck.x + cos * x + sin * z, z: truck.z - sin * x + cos * z };
        if (i === 100) {
          assert.ok(Math.abs(y - .06) < 1e-8);
          assert.ok(side * (point.x - truck.x) > 0);
        }
        for (const stop of chapter.stops) assert.ok(distance(point, stop) > radius, stop.label);
        for (const item of pickups) assert.ok(distance(point, item) > 1.65, chapter.place);
        if (y > 2) continue;
        const edge = { x: side * 9, z: point.z };
        keepInLane(edge, stage);
        assert.ok(side * (point.x - edge.x) > 0, chapter.place);
      }
    }
  }
});
