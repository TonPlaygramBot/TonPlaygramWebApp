import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, distance, effects, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { armorCapacity, gear, hasBonus, staggerFactor } from '../webapp/src/games/tiranastreets-november/revolucion/gear.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { crowdSizes, preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { nextCamera } from '../webapp/src/games/tiranastreets-november/revolucion/sessionCamera.mjs';
import { keepInLane } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';

const idle = { x: 0, y: 0, sprint: false, action: false };
const start = (mode, options) => begin(0, false, { ...preset(mode), ...options });
const visit = (state, { x, z }) => {
  Object.assign(state.player, { x, z, vx: 0, vz: 0 });
  step(state, idle, tick);
};

for (const mode of ['free', 'sandbox']) {
  test(mode + ' gives Turi five reachable wearables away from the entrance and rally ball', () => {
    const s = start(mode);
    assert.deepEqual(s.gearPickups.map(item => item.id), gear.map(item => item.id));
    const { ball, pad } = s.session.item;
    for (const item of s.gearPickups) {
      const position = { x: item.x, z: item.z };
      keepInLane(position, s.stage, s.trucks);
      assert.equal(position.x, item.x);
      assert.ok(item.z < 0 && item.z >= -72);
      for (const other of [s.player, ball, pad, s.cheer, ...s.gearPickups, ...s.pickups]) {
        if (other !== item) assert.ok(distance(item, other) > 3.3, item.id);
      }
    }
  });

  test(mode + ' auto-equips once per item with Kit active and resets on restart', () => {
    const s = start(mode);
    commandArcade(s, { type: 'select', kind: 'ink' });
    nextCamera(s.session.camera);
    for (const item of s.gearPickups) {
      visit(s, item);
      assert.equal(item.taken, true);
      assert.equal(s.equipped[item.id], true);
      assert.ok(s.gearNotice.includes(item.name));
      assert.equal(s.duel.player.selected, 'ink');
      assert.equal(s.session.camera.kind, 'first');
    }
    for (const item of s.gearPickups) visit(s, item);
    assert.equal(s.events.filter(e => e === 'pickup').length, gear.length);
    assert.equal(s.prints, 0);
    assert.equal(s.session.item.phase, 'loose');
    const retry = start(mode);
    assert.equal(retry.armor, 0);
    assert.ok(retry.gearPickups.every(item => !item.taken && !retry.equipped[item.id]));
  });

  test(mode + ' shares vest armor and helmet protection with the active game clock', () => {
    const s = start(mode);
    commandArcade(s, { type: 'select', kind: 'chalk' });
    const vest = s.gearPickups.find(item => item.id === 'vest');
    visit(s, vest);
    assert.equal(s.duel.player.armor, armorCapacity);
    visit(s, s.gearPickups.find(item => item.id === 'motorbike'));
    for (const id of ['mask', 'goggles', 'helmet']) {
      assert.ok(hasBonus(s.equipped, id));
      assert.equal(s.equipped[id], false);
    }
    // Isolate the wave from the separate crowd contact in the starting square.
    const wave = { x: 0, z: -26, type: 'water', source: s.trucks[0].model, hit: false, age: 0 };
    s.hazards.push(wave);
    visit(s, wave);
    assert.equal(wave.hit, true);
    assert.equal(s.stagger, .65 * staggerFactor);
    assert.equal(s.armor, armorCapacity - effects.water.damage);
    assert.equal(s.resolve, 100);
    visit(s, vest);
    assert.equal(s.duel.player.armor, armorCapacity - effects.water.damage);
  });
}

test('the starter helmet is reachable on foot with Kit active across sandbox crowd sizes', () => {
  for (const count of crowdSizes) {
    const s = start('sandbox', { count });
    const helmet = s.gearPickups.find(item => item.id === 'motorbike');
    commandArcade(s, { type: 'select', kind: 'ink' });
    for (let i = 0; i < 120 && !helmet.taken; i++) {
      const gap = Math.max(1, distance(s.player, helmet));
      step(s, { ...idle, x: (helmet.x - s.player.x) / gap, y: (s.player.z - helmet.z) / gap }, tick);
    }
    assert.ok(s.equipped.motorbike, count + ' NPCs');
    assert.equal(s.duel.player.selected, 'ink');
    assert.equal(s.events.filter(e => e === 'pickup').length, 1);
  }
});

test('spectator control cannot collect gear, returning to Turi restores collection', () => {
  const s = start('sandbox');
  for (let i = 0; i < 4; i++) nextCamera(s.session.camera);
  assert.equal(s.session.camera.kind, 'spectator');
  const item = s.gearPickups[0];
  visit(s, item);
  assert.equal(item.taken, false);
  nextCamera(s.session.camera);
  visit(s, item);
  assert.equal(item.taken, true);
});

test('Turi can collect equipment in every drill while the practice lane stays open', () => {
  for (const practice of ['contact', 'guard', 'panel']) {
    const s = start('sandbox', { practice });
    const partner = s.duel.actors[s.duel.partner];
    commandArcade(s, { type: 'select', kind: 'chalk' });
    assert.equal(s.gearPickups.length, gear.length);
    for (const item of s.gearPickups) {
      assert.ok(Math.abs(item.x) > 3 && distance(item, partner) > 3.3);
      visit(s, item);
      assert.equal(s.equipped[item.id], true);
    }
    assert.equal(s.duel.player.selected, 'chalk');
    assert.equal(s.duel.player.armor, armorCapacity);
    assert.equal(s.duel.actors[s.duel.partner], partner);
  }
});

test('retired officer settings load Turi’s gear while the civic bonus stays separate', () => {
  const drills = ['contact', 'guard', 'panel'].map(practice => start('sandbox', { practice, police: true }));
  for (const s of [start('free', { mode:'police' }), start('sandbox', { police: true }), ...drills]) {
    assert.deepEqual(s.gearPickups.map(item => item.id), gear.map(item => item.id));
    assert.equal(s.armor, 0);
  }
  const bonus = begin(0, true);
  assert.deepEqual(bonus.gearPickups, []);
  assert.equal(bonus.armor, 0);
});

test('close crowd contact spends live armor before resolve, carries over the excess and honors helmet bonuses', () => {
  for (const [gearId, armor] of [[null, 0], ['helmet', 3], ['motorbike', armorCapacity]]) {
    const s = start('free');
    commandArcade(s, { type: 'select', kind: 'ink' });
    if (gearId) {
      visit(s, s.gearPickups.find(item => item.id === 'vest'));
      visit(s, s.gearPickups.find(item => item.id === gearId));
      assert.equal(s.session.impact, 0);
      assert.equal(s.armor, armorCapacity);
      s.armor = armor;
    }
    Object.assign(s.session.crowd.agents[0], { x: 0, z: -26.85, vx: 0, vz: 0 });
    visit(s, { x: 0, z: -26 });
    assert.ok(s.session.impact > 0);
    assert.equal(s.stagger, .24 * (gearId ? staggerFactor : 1));
    assert.equal(s.resolve, 100 - Math.max(0, 5 - armor));
    assert.equal(s.armor, Math.max(0, armor - 5));
    assert.equal(s.duel.player.armor, s.armor);
  }
});

test('simultaneous water and crowd contact use the same vest balance and preserve the longer stagger', () => {
  const s = start('sandbox');
  commandArcade(s, { type: 'select', kind: 'chalk' });
  for (const id of ['vest', 'motorbike']) visit(s, s.gearPickups.find(item => item.id === id));
  const wave = { x: 0, z: -26, type: 'water', source: s.trucks[0].model, hit: false, age: 0 };
  s.hazards.push(wave);
  Object.assign(s.session.crowd.agents[0], { x: 0, z: -26.85, vx: 0, vz: 0 });
  visit(s, wave);
  assert.equal(wave.hit, true);
  assert.ok(s.session.impact > 0);
  assert.equal(s.armor, armorCapacity - effects.water.damage - 5);
  assert.equal(s.stagger, .65 * staggerFactor);
  assert.equal(s.resolve, 100);
});
