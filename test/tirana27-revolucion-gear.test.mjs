import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, chapters, distance, effects, radius, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { gear } from '../webapp/src/games/tiranastreets-november/revolucion/gear.mjs';
import { keepInLane, parkingFor } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
const ids = ['goggles', 'helmet', 'mask', 'vest'];
const pickupRadius = 1.65;
const dt = 1 / 60;
const tick = s => step(s, idle, dt);

function visit(s, { x, z }) {
  Object.assign(s.player, { x, z });
  tick(s);
}

function equip(...items) {
  const s = begin(0);
  for (const id of items) visit(s, s.gearPickups.find(item => item.id === id));
  return s;
}

function contact(s, type) {
  const { x, z } = s.player;
  s.hazards.push({ type, age: 0, x, z, hit: false });
  tick(s);
  assert.ok(s.hazards.at(-1).hit, type);
  return s;
}

test('each mission offers four distinct, reachable gear pickups away from stops, prints and vehicles', () => {
  assert.deepEqual(gear.map(g => g.id).sort(), ids);
  for (const g of gear) assert.ok(g.name && g.benefit && g.color != null, g.id);
  for (const [stage, chapter] of chapters.entries()) {
    const s = begin(stage);
    assert.deepEqual(s.gearPickups.map(g => g.id).sort(), ids);
    for (const item of s.gearPickups) {
      const point = { x: item.x, z: item.z };
      keepInLane(point, stage);
      assert.equal(point.x, item.x, chapter.place);
      assert.ok(item.z >= -72 && item.z <= 3, chapter.place);
      for (const stop of chapter.stops) assert.ok(distance(item, stop) > radius + pickupRadius, stop.label);
      for (const other of [...s.pickups, ...s.gearPickups]) {
        if (other !== item) assert.ok(distance(item, other) > 2 * pickupRadius, item.id);
      }
      for (const truck of parkingFor(stage)) {
        const dx = item.x - truck.x, dz = item.z - truck.z;
        const c = Math.cos(truck.yaw), sin = Math.sin(truck.yaw);
        const x = Math.max(0, Math.abs(c * dx - sin * dz) - 2.55 / 2);
        const z = Math.max(0, Math.abs(sin * dx + c * dz) - 7 / 2);
        assert.ok(Math.hypot(x, z) > pickupRadius, item.id);
      }
    }
  }
});

test('gear is mission-local, cues once per item, and never sets or clears print bits', () => {
  const s = begin(0);
  visit(s, s.pickups[0]);
  const bits = s.prints;
  assert.ok(bits);
  s.events.length = 0;
  for (const item of s.gearPickups) {
    assert.equal(s.equipped[item.id], false);
    visit(s, item);
    assert.equal(s.equipped[item.id], true);
    assert.equal(item.taken, true);
    assert.ok(s.gearNotice.includes(gear.find(g => g.id === item.id).name));
    assert.equal(s.prints, bits);
  }
  for (let i = 0; i < 150; i++) tick(s);
  assert.equal(s.gearNotice, '');
  for (const item of s.gearPickups) visit(s, item);
  assert.deepEqual(s.events, ids.map(() => 'pickup'));
  assert.equal(s.armor, 30);
  assert.equal(s.gearNotice, '');
  assert.equal(s.prints, bits);
  for (const fresh of [begin(0), begin(1)]) {
    assert.deepEqual(fresh.equipped, { mask: false, goggles: false, helmet: false, vest: false });
    assert.equal(fresh.armor, 0);
    assert.equal(fresh.gearNotice, '');
    assert.ok(fresh.gearPickups.every(item => !item.taken));
  }
});

test('gear changes only its own arcade costs and timers', () => {
  for (const [type, effect] of Object.entries(effects)) {
    const plain = contact(begin(0), type);
    const fog = type === 'drone' || type === 'mist';
    assert.equal(plain.resolve, 100 - effect.damage, type);
    if (fog || type === 'haze') assert.ok(plain.blur > 0, type);
    for (const id of ['mask', 'goggles', 'helmet']) {
      const s = contact(equip(id), type);
      const cost = id === 'mask' && fog ? effect.damage / 2 : effect.damage;
      assert.equal(s.resolve, 100 - cost, id);
      assert.equal(s.stagger, plain.stagger * (id === 'helmet' ? .5 : 1), id);
      assert.ok(Math.abs(s.blur - plain.blur * (id === 'goggles' ? .3 : 1)) < 1e-8, id);
    }
  }
});

test('equipping an item also shortens an active timer exactly once', () => {
  for (const [id, field, factor] of [['goggles', 'blur', .3], ['helmet', 'stagger', .5]]) {
    const s = contact(begin(0), 'haze');
    const remaining = (s[field] - dt) * factor;
    visit(s, s.gearPickups.find(item => item.id === id));
    assert.ok(Math.abs(s[field] - remaining) < 1e-8);
    tick(s);
    assert.ok(Math.abs(s[field] - (remaining - dt)) < 1e-8);
  }
});

test('armor absorbs the reduced cost, spills over to resolve and cannot refill on a revisit', () => {
  const s = equip('mask', 'vest');
  assert.equal(s.armor, 30);
  contact(s, 'mist');
  assert.equal(s.armor, 25);
  assert.equal(s.resolve, 100);
  for (let i = 0; i < 60; i++) tick(s);
  contact(s, 'pulse');
  assert.equal(s.armor, 5);
  assert.equal(s.resolve, 100);
  for (let i = 0; i < 60; i++) tick(s);
  contact(s, 'drone');
  assert.equal(s.armor, 0);
  assert.equal(s.resolve, 99);
  visit(s, s.gearPickups.find(item => item.id === 'vest'));
  assert.equal(s.armor, 0);
});
