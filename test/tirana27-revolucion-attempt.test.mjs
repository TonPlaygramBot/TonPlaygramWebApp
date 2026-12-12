import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, effects } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { arrestTime, stepContact, stepSurrender } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';

const dt = 1 / 60;
function tick(s, frames = 1) {
  for (let i = 0; i < frames; i++) {
    s.elapsed += dt;
    stepContact(s, dt, effects);
  }
}

function atLine() {
  const s = begin(0);
  s.player.z = s.contact.line + 1.78;
  return s;
}

test('a single officer warns, reaches and holds even when another officer steps closer', () => {
  const s = atLine(), c = s.contact;
  tick(s, 16);
  const index = c.officer, actor = c.officers[index];
  assert.equal(c.phase, 'warn');
  assert.equal(actor.duel.reach, 0);
  s.player.x = c.officers[index + 1].x;
  tick(s, 54);
  assert.equal(c.officer, index);
  assert.equal(c.phase, 'reach');
  assert.ok(actor.duel.reach > 0 && actor.duel.reach < 1);
  assert.notEqual(c.attending, index);
  tick(s, 45);
  assert.equal(c.phase, 'hold');
  assert.equal(actor.duel.reach, 1);
  const paused = structuredClone(s);
  stepContact(s, 0, effects);
  assert.deepEqual(s, paused);
  tick(s, Math.round(arrestTime / dt) - 115);
  assert.equal(s.outcome, 'arrested');
  assert.equal(s.events.filter(e => e === 'lose').length, 1);
});

test('losing the owner or overlap cancels a hold and a new officer starts from zero', () => {
  for (const change of ['stun', 'fall', 'dash', 'move', 'replace']) {
    const s = atLine(), c = s.contact;
    tick(s, 119);
    assert.equal(c.phase, 'hold');
    const actor = c.officers[c.officer];
    if (change === 'dash') s.duel.player.dash = .2;
    else if (change === 'move') s.player.x = 3.2;
    else if (change === 'replace') actor.id += 100;
    else actor.duel[change] = .5;
    tick(s);
    assert.equal(c.phase, 'idle', change);
    assert.equal(c.officer, -1);
    assert.equal(c.risk, 0);
    assert.equal(actor.duel.reach, 0);
    assert.equal(s.outcome, '');
    s.duel.player.dash = 0;
    tick(s);
    assert.equal(c.phase, 'warn');
    assert.equal(c.risk, dt / arrestTime);
    if (change === 'stun' || change === 'fall') assert.notEqual(c.ownerId, actor.id);
  }
});

test('an intervening panel interrupts an attempt until the path opens', () => {
  const s = atLine(), c = s.contact;
  tick(s, 92);
  const actor = c.officers[c.officer];
  assert.equal(c.phase, 'reach');
  s.duel.walls = [{ minX: -8, maxX: 8, minY: 0, maxY: 2, minZ: c.line + .8, maxZ: c.line + .9, material: 'wall' }];
  tick(s, 175);
  assert.equal(c.phase, 'idle');
  assert.equal(c.risk, 0);
  assert.equal(actor.duel.reach, 0);
  assert.equal(s.outcome, '');
  s.duel.walls.length = 0;
  tick(s);
  assert.equal(c.phase, 'warn');
});

test('a marcher attempt never transfers to a different owner or marcher', () => {
  for (const change of ['officer', 'marcher', 'stun']) {
    const s = atLine(), c = s.contact;
    s.player.z = c.line + 2.7;
    Object.assign(c.followers[0], { x: -2.25, z: c.line + 1.5 });
    tick(s, 100);
    const actor = c.officers[c.attending], person = c.followers[c.marcherIndex];
    assert.equal(c.marcherPhase, 'hold');
    assert.equal(actor.duel.reach, 1);
    if (change === 'officer') actor.duel.fall = .8;
    if (change === 'marcher') person.id += 100;
    if (change === 'stun') person.duel.stun = .4;
    tick(s);
    assert.equal(c.marcherRisk, 0);
    assert.equal(c.marcherPhase, 'idle');
    assert.equal(actor.duel.reach, 0);
    assert.equal(c.attending, -1);
    assert.equal(c.detained, 0);
    assert.equal(person.held, false);
  }
});

test('surrender clears both attempt poses and all warning state', () => {
  const s = atLine(), c = s.contact;
  tick(s, 96);
  assert.ok(c.officers.some(o => o.duel.reach > 0));
  stepSurrender(s, dt);
  assert.equal(c.risk, 0);
  assert.equal(c.marcherRisk, 0);
  assert.equal(c.phase, 'idle');
  assert.equal(c.marcherPhase, 'idle');
  assert.ok(c.officers.every(o => o.duel.reach === 0));
});

test('a support officer leaving the scene releases Turi and cannot advance the clock offscreen', () => {
  const s = atLine(), c = s.contact;
  const officer = c.support[0];
  Object.assign(officer, { visible: true, x: -4.2, z: c.line + 1.1 });
  Object.assign(s.player, { x: officer.x, z: officer.z + 1.65 });
  tick(s, 80);
  assert.equal(c.ownerId, officer.id);
  assert.equal(c.phase, 'reach');
  assert.ok(officer.duel.reach > 0);
  officer.visible = false;
  tick(s, 120);
  assert.equal(c.risk, 0);
  assert.equal(c.ownerId, -1);
  assert.equal(officer.duel.reach, 0);
  assert.equal(s.outcome, '');
});
