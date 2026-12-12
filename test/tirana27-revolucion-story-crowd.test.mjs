import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, distance, effects, goal, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { stepContact } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { stepClash } from '../webapp/src/games/tiranastreets-november/revolucion/clash.mjs';

const dt = 1 / 60;
const idle = { x: 0, y: 0, action: false, sprint: false };

function start() {
  const s = begin(0);
  s.nextEffect = Infinity;
  return s;
}

test('marchers gather at separate destinations when Turi waits and do not mirror a sideways step', () => {
  const s = start(), c = s.contact;
  const ids = [...c.officers, ...c.support, ...c.followers].map(a => a.id);
  assert.equal(ids.length, new Set(ids).size);
  for (let i = 0; i < 160; i++) step(s, idle, dt);
  assert.equal(distance(s.player, { x: 0, z: 0 }), 0);
  const active = c.followers.filter(a => a.visible);
  assert.ok(active.some(a => a.z < -8));
  assert.ok(active.some(a => a.z > 0));
  assert.ok(c.cohesion > 0 && c.cohesion < 1);
  const still = structuredClone(s);
  for (let i = 0; i < 36; i++) {
    step(s, { ...idle, x: 1 }, dt);
    step(still, idle, dt);
  }
  assert.ok(s.player.x > 2);
  assert.ok(c.followers[1].x > still.contact.followers[1].x + .8);
  assert.equal(c.followers[2].goalX, still.contact.followers[2].goalX);
  assert.equal(c.followers[2].goalZ, still.contact.followers[2].goalZ);
});

test('overlapping bodies separate, then a slip startles a neighbour and recovery is replayable', () => {
  const s = start();
  const a = s.contact.followers[2], b = s.contact.followers[3];
  b.x = a.x;
  b.z = a.z;
  stepContact(s, dt, effects);
  assert.ok(distance(a, b) > .79);
  Object.assign(b, { x: a.x + 1, z: a.z + 1.3 });
  s.hazards.push({ type: 'water', x: a.x, z: a.z, age: 0, hit: false });
  stepContact(s, dt, effects);
  assert.equal(a.state, 'stumble');
  assert.ok(a.stamina < .9 && a.vz > 0);
  assert.equal(b.state, 'react');
  s.hazards.length = 0;
  const copy = structuredClone(s);
  for (let i = 0; i < 90; i++) {
    step(s, idle, dt);
    step(copy, idle, dt);
    if (i === 40) assert.ok(a.state === 'recover' && a.lean > 0);
  }
  assert.equal(a.recovery, 0);
  assert.equal(a.lean, 0);
  assert.deepEqual(copy, s);
});

test('dispersing from a live zone changes push momentum and clears when the street opens', () => {
  const s = start(), stop = goal(s).stop;
  Object.assign(s.player, { x: stop.x, z: stop.z });
  for (let i = 0; i < 180; i++) step(s, idle, dt);
  const together = structuredClone(s);
  s.hazards.push({ type: 'mist', x: stop.x, z: stop.z, age: 0, hit: false });
  for (const game of [s, together]) {
    stepContact(game, dt, effects);
    stepClash(game, { ...idle, action: true }, true, stop, dt);
  }
  assert.ok(s.contact.followers.some(a => a.visible && a.state === 'disperse'));
  assert.ok(s.contact.cohesion < together.contact.cohesion);
  assert.ok(s.clash.ground < together.clash.ground);
  s.hazards.length = 0;
  for (let i = 0; i < 60; i++) step(s, idle, dt);
  assert.ok(s.contact.followers.every(a => a.disperse === 0));
});

test('a street warning alone causes no reaction and continuous slick contact causes just one stumble', () => {
  const s = start(), a = s.contact.followers[2];
  const patch = { type: 'water', x: a.x, z: a.z, age: -.4, hit: false };
  s.hazards.push(patch);
  stepContact(s, dt, effects);
  assert.equal(a.recovery, 0);
  const states = [];
  for (let i = 0; i < 88; i++) {
    Object.assign(patch, { x: a.x, z: a.z, age: i * dt });
    stepContact(s, dt, effects);
    if (states.at(-1) !== a.state) states.push(a.state);
  }
  assert.deepEqual(states.slice(0, 2), ['stumble', 'recover']);
  assert.equal(states.filter(state => state === 'stumble').length, 1);
  assert.equal(a.recovery, 0);
});

test('a sustained story push moves the volunteers into contact and plays a response on both rigs', () => {
  for (const fps of [30, 60, 120]) {
    const s = start();
    let reaction = false, stumble = false;
    for (let i = 0; i < fps * 8 && !s.index; i++) {
      const { target, near } = goal(s);
      const x = target.x - s.player.x, y = s.player.z - target.z;
      step(s, near ? { ...idle, action: true } : { ...idle, x, y }, 1 / fps);
      reaction ||= s.contact.officers.some(a => a.state === 'react' && a.recoil > .01);
      stumble ||= s.contact.followers.some(a => a.state === 'stumble' && a.lean > .01);
    }
    assert.ok(reaction && stumble, 'both reactions at ' + fps + ' Hz');
    assert.equal(s.index, 1);
    assert.equal(s.outcome, '');
  }
});
