import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, chapters, distance, effects, radius, slipDuration, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { sprayHead, sprayPoint } from '../webapp/src/games/tiranastreets-november/revolucion/windSprayPath.mjs';
import { keepInLane, parkingFor } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';
import { previewStep, previewTrucks, waterContact } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

const still = { x: 0, y: 0, action: false, sprint: false };

test('a wet step makes one splash and the ripples stay behind as Turi recovers', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const s = begin(0);
    s.hazards.push({ type: 'water', source: 'black', x: 0, z: 0, age: -.08, hit: false });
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

test('both vehicles leave empty, refill and return before the next display', () => {
  for (const fps of [30, 60, 120]) {
    const trucks = previewTrucks(0);
    const log = trucks.map(() => ['flow']);
    for (let i = 0; i < fps * 12; i++) {
      previewStep(trucks, 1 / fps);
      trucks.forEach((truck, index) => {
        const { water, state, z, homeZ } = truck;
        if (state !== log[index].at(-1)) log[index].push(state);
        assert.ok(water >= 0 && water <= 1);
        if (state === 'leaving') assert.equal(water, 0);
        if (state === 'refill') assert.ok(z < homeZ);
        if (state === 'returning') assert.equal(water, 1);
        if (state === 'flow') assert.equal(z, homeZ);
      });
    }
    for (const states of log) assert.deepEqual(states.slice(0,6), ['flow','leaving','refill','returning','parked','flow']);
  }
});

test('visual water stops on an inactive clock, including reduced motion', () => {
  for (const reduced of [true,false]) {
    assert.equal(sprayHead(-1, reduced), 0);
    assert.equal(sprayHead(2.8, reduced), 1);
  }
  assert.ok(sprayHead(.3, false) < sprayHead(.5, false));
  assert.equal(sprayHead(.1, true), 1);
});

function runFor(s, seconds, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) step(s, still, 1 / fps);
}

test('no vehicle, no water, even if the truck leaves during the warning or the active wave', () => {
  for (const time of [0, 4.5, 6.5]) {
    const s = begin(0);
    runFor(s, time);
    s.trucks.length = 0;
    runFor(s, 9 - time);
    assert.equal(s.hazards.length, 0);
    assert.equal(s.wet, 0);
    assert.equal(s.resolve, 100);
    if (!time) assert.deepEqual(s.events, []);
  }
  const empty = begin(0);
  for (const truck of empty.trucks) truck.water = 0;
  runFor(empty, 7);
  assert.deepEqual(empty.hazards, []);
  assert.deepEqual(empty.events, []);
  assert.deepEqual(begin(1,true).trucks, []);
});

test('the foam can cause a single slip, the outer drops and receding patch only wet clothes', () => {
  for (const [x, z, slips] of [[0,-10,true], [3.7,-9,false], [0,0,false], [6,0,false]]) {
    const s = begin(0);
    Object.assign(s.player, {x, z});
    runFor(s, 8.3);
    assert.equal(s.resolve, slips ? 84 : 100);
    assert.equal(s.wet > 0, x !== 6);
    assert.equal(s.events.filter(e => e === 'splash').length, slips ? 1 : 0);
    assert.equal(s.events.filter(e => e === 'hit').length, slips ? 1 : 0);
    assert.equal(s.hazards[0].x, 0);
    assert.ok(Math.abs(s.hazards[0].z - 2.25) < .2);
  }
  const patch = {x:0,z:0,age:-.2};
  assert.equal(waterContact(patch,patch,effects.water),'dry');
  patch.age = 2;
  assert.equal(waterContact(patch,patch,effects.water),'wet');
});

test('mission gauges alternate independently, release blocked space while away and reset on retry', () => {
  for (const fps of [30,60,120]) {
    const s = begin(0);
    const [white, black] = s.trucks;
    runFor(s, 7, fps);
    assert.equal(black.state, 'flow');
    assert.ok(Math.abs(black.water - .6) < .02);
    assert.equal(white.water, 1);
    runFor(s, 3, fps);
    assert.equal(black.state, 'leaving');
    assert.ok(black.z < black.homeZ);
    assert.equal(black.water, 0);
    assert.equal(s.hazards.length, 0);
    runFor(s, 4, fps);
    assert.equal(black.state, 'refill');
    assert.ok(black.water > 0 && black.water < 1);
    const edge = {x: 9,z:black.z};
    keepInLane(edge, 0, s.trucks);
    assert.equal(edge.x, 8.7);
    assert.equal(s.wet, 0);
    runFor(s, 5, fps);
    assert.equal(white.state, 'flow');
    assert.equal(black.state, 'refill');
    runFor(s, 4, fps);
    assert.equal(black.state, 'returning');
    assert.equal(black.water, 1);
    runFor(s, 4, fps);
    assert.equal(black.state, 'parked');
    assert.equal(black.homeZ, black.z);
    assert.ok(begin(0).trucks.every(t => t.water === 1 && t.state === 'parked'));
  }
});

test('water events in every chapter stay tied to an available truck and never track the player', () => {
  for (const stage of chapters.keys()) {
    const left = begin(stage), right = begin(stage);
    left.player.x = -5;
    right.player.x = 5;
    let observed = false;
    for (let frame = 0; frame < 30 * 23; frame++) {
      step(left, still, 1 / 30);
      step(right, still, 1 / 30);
      const water = s => s.hazards.find(h => h.type === 'water');
      const patch = water(left);
      assert.deepEqual(patch, water(right));
      if (!patch || patch.age < 0) continue;
      observed = true;
      const t = left.trucks.find(t => t.model === patch.source);
      assert.equal(t.state, 'flow');
      assert.equal(t.z, t.homeZ);
      assert.ok(t.water > 0);
    }
    assert.ok(observed);
  }
});

test('wet-only contact preserves armor and movement and drying ends the indicator', () => {
  const s = begin(0);
  s.armor = 30;
  runFor(s, 8.25);
  assert.ok(s.wet > 0);
  assert.equal(s.armor, 30);
  assert.equal(s.stagger, 0);
  assert.equal(s.stamina, 100);
  assert.equal(s.slip.age, -1);
  s.nextEffect = Infinity;
  runFor(s, 4);
  assert.equal(s.wet, 0);
  assert.equal(s.resolve, 100);
});

test('the decorative water stays outside the playable street and clear of mission markers', () => {
  for (const [stage, chapter] of chapters.entries()) {
    const state = begin(stage);
    const pickups = [...state.pickups, ...state.gearPickups, state.cheer];
    for (const truck of parkingFor(stage)) {
      const black = truck.model === 'black', side = Math.sign(truck.x);
      const cos = Math.cos(truck.yaw), sin = Math.sin(truck.yaw);
      const start = sprayPoint(0, side, black);
      assert.ok(Math.abs(start.x) < 1e-8 && start.y > 2);
      for (let i = 0; i <= 100; i++) {
        const { x, y, z } = sprayPoint(i / 100, side, black);
        assert.ok([x, y, z].every(Number.isFinite) && y >= 0);
        const point = { x: truck.x + cos * x + sin * z, z: truck.z - sin * x + cos * z };
        if (i === 100) {
          assert.ok(start.z - z > 10 && Math.abs(x) < start.z - z);
          assert.ok(side * (point.x - truck.x) > 0);
        }
        for (const stop of chapter.stops) assert.ok(distance(point, stop) > radius, stop.label);
        for (const item of pickups) assert.ok(distance(point, item) > 1.65, chapter.place);
        assert.ok(Math.abs(y - start.y) < .35, "spray stays nearly level");
        const edge = { x: side * 9, z: point.z };
        keepInLane(edge, stage);
        assert.ok(side * (point.x - edge.x) > 0, chapter.place);
      }
    }
  }
});
