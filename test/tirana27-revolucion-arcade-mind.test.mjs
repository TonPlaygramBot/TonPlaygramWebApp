import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { thinkArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeMind.mjs';
import { createCrowd, stepCrowd } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';

function stats() {
  return {
    stamina: 100, morale: 80, health: 100, balance: 100, stun: 0, fall: 0,
    reaction: 0, reach: 0, action: null, guard: 0, slow: 0, facing: 0
  };
}

function actor(id, x, z, faction = 'police') {
  return { id, x, z, yaw: faction === 'police' ? Math.PI : 0, faction, duel: stats() };
}

function street(...actors) {
  return {
    stage: 0, player: { x: 0, z: -5 }, trucks: [],
    duel: { engaged: true, actors, effects: [], zones: [], partner: -1, player: stats() }
  };
}

// A successful attempt is recorded without touching the actor. This checks
// the mind's own turn limits independently of any pose or hit lockout.
function run(s, ticks) {
  const attempts = [];
  for (let i = 0; i < ticks; i++) {
    thinkArcade(s, 1/60, (a, id) => {
      attempts.push({ i, actor: a.id, recipient: id });
      return true;
    });
  }
  return attempts;
}

test('tags require an invitation, a warning and a free turn, with replayable pauses', () => {
  const s = street(actor(0, 0, -6.2), actor(1, .4, -6.22), actor(2, -.5, -6.25));
  const roster = s.duel.actors;
  s.duel.engaged = false;
  assert.deepEqual(run(s, 60), []);
  assert.ok(roster.every(a => !a.duel.brain));
  s.duel.engaged = true;
  assert.deepEqual(run(s, 20), []);
  assert.equal(roster.filter(a => a.duel.brain.target === -1).length, 1);
  const copy = structuredClone(s);
  thinkArcade(s, 0, assert.fail);
  assert.deepEqual(s, copy);
  const attempts = run(s, 480);
  assert.deepEqual(attempts, run(copy, 480));
  assert.deepEqual(s, copy);
  assert.ok(attempts.length >= 2);
  for (let i = 0; i < attempts.length; i++) {
    assert.equal(attempts[i].recipient, -1);
    if (i) assert.ok(attempts[i].i - attempts[i-1].i > 120);
  }
});

test('line of sight is checked again before a tag and sounds only reveal their own position', () => {
  const npc = actor(0, 0, -6.3);
  const s = street(npc);
  run(s, 20);
  const mind = npc.duel.brain;
  assert.equal(mind.target, -1);
  s.duel.walls = [{ minX: -2, minY: 0, minZ: -6, maxX: 2, maxY: 2, maxZ: -6, material: 'wall' }];
  s.duel.effects.push({ author: -1, x: 1, y: 1, z: -6.3, age: .1 });
  assert.deepEqual(run(s, 40), []);
  assert.equal(mind.mode, 'listen');
  assert.equal(mind.target, null);
  assert.equal(mind.heading, Math.PI / 2);
  s.player.x = -.65;
  assert.deepEqual(run(s, 40), []);
  assert.equal(mind.heading, Math.PI / 2);
  s.duel.effects.length = 0;
  assert.deepEqual(run(s, 40), []);
  assert.equal(mind.mode, 'observe');
  assert.equal(mind.looking, false);
});

test('reaction locks, surrender, hidden actors and the practice partner cannot initiate tags', () => {
  for (const key of ['stun', 'fall', 'reach', 'action', 'stamina', 'balance', 'health', 'morale']) {
    const npc = actor(0, 0, -6.2);
    npc.duel[key] = key === 'action' ? {phase:'wind'} : 1;
    const s = street(npc);
    assert.deepEqual(run(s, 100), [], key);
    assert.equal(npc.duel.guard, 0);
  }
  const s = street(actor(0, 0, -6.2), actor(1, 0, -5, 'marcher'));
  s.duel.actors[0].hidden = true;
  assert.deepEqual(run(s, 120), []);
  s.duel.actors[0].hidden = false;
  s.duel.partner = 1;
  s.duel.actors[1].duel.guard = .75;
  assert.deepEqual(run(s, 120), []);
  assert.equal(s.duel.actors[1].duel.guard, .75);
  s.duel.partner = -1;
  s.contact = { surrenderTime: .1 };
  assert.deepEqual(run(s, 120), []);
});

test('NPCs support a teammate, avoid a live field, then resume local tag exchanges', () => {
  const a = actor(0, 0, -10), b = actor(1, 0, -7);
  b.duel.fall = .5;
  const s = street(a,b);
  run(s, 30);
  assert.equal(a.duel.brain.mode, 'support');
  assert.ok(a.duel.guard > 0);
  s.duel.zones.push({ x: 0, y: 0, z: -10, radius: 1, age: .5, life: 2 });
  run(s, 30);
  assert.equal(a.duel.brain.mode, 'avoid');
  assert.ok(Math.abs(a.duel.brain.x) > 1);
  s.duel.zones[0].age = 2;
  b.duel.fall = 0;
  b.faction = 'marcher';
  b.z = -8.7;
  b.yaw = 0;
  const attempts = run(s, 100);
  assert.ok(attempts.some(({actor, recipient}) => actor === 0 && recipient === 1));
});

test('a session follows the stored observation, with slow and stumble independent of frame count', () => {
  const crowd = createCrowd(60, 27, 45);
  const s = street(...crowd.agents);
  s.session = { config: {seed: 27}, crowd };
  const a = crowd.agents[0];
  for (const npc of crowd.agents) npc.duel = stats();
  Object.assign(a, { x: 0, z: -40 });
  s.player.z = -37.5;
  const frame = {
    stage: 0, player: { ...s.player, vx: 0, vz: 0 }, police: false, hazards: [], trucks: [],
    focus: {x: -4, z: -42}, event: 'gather', tension: 45, time: 0
  };
  stepCrowd(crowd, frame, 1/60);
  run(s, 35);
  assert.equal(a.duel.brain.mode, 'approach');
  const before = a.z;
  a.vx = a.vz = 0;
  const slow = structuredClone(crowd);
  slow.agents[0].duel.slow = 1.5;
  for (const group of [crowd, slow]) {
    for (let i = 0; i < 20; i++) stepCrowd(group, frame, 1/60);
  }
  assert.ok(slow.agents[0].z > before);
  assert.ok(a.z > slow.agents[0].z);
  a.duel.stun = .5;
  stepCrowd(crowd, frame, 1/60);
  assert.equal(a.state, 'react');
  run(s, 1);
  assert.equal(a.duel.brain.moving, false);
});

test('guard windows leave breaks, and a group escort takes priority over game actions', () => {
  const npc = actor(0, 0, -7.5);
  const s = street(npc);
  s.session = { police: false, config: {seed: 13}, escort: { id: -1 } };
  run(s, 38);
  assert.ok(npc.duel.guard > .8);
  let resting = false;
  for (let i = 0; i < 70; i++) {
    run(s, 1);
    resting ||= npc.duel.guard === 0;
  }
  assert.ok(resting);
  s.session.escort.id = npc.id;
  s.player.z = -6.2;
  assert.deepEqual(run(s, 120), []);
  assert.equal(npc.duel.guard, 0);
  assert.equal(npc.duel.brain.target, null);
  s.session.escort.id = -1;
  s.session.camera = {kind:'spectator'};
  assert.deepEqual(run(s, 120), []);
  assert.equal(npc.duel.brain.target, null);
});

test('crowded exchanges keep a bounded animation budget and follow individual clocks', () => {
  const people = [];
  for (let i = 0; i < 12; i++) {
    people.push(actor(i*2, -6+i, -10));
    people.push(actor(i*2+1, -6+i, -8.76, 'marcher'));
  }
  const s = street(...people);
  s.session = { police: false, config: {seed: 19} };
  let active = 0;
  for (let tick = 0; tick < 90; tick++) {
    thinkArcade(s, 1/60, (person, id) => {
      person.duel.action = { phase: 'wind' };
      assert.notEqual(people[id].faction, person.faction);
      active++;
      return true;
    });
    assert.ok(active <= 4);
  }
  assert.equal(active, 4);
  assert.ok(new Set(people.map(a => a.duel.brain.next)).size > 20);
  assert.ok(people.filter(a => a.duel.action).every(a => !a.duel.guard));
});

test('a Sandbox invitation results in real NPC contacts through the campaign loop', () => {
  const s = begin(0, false, { ...preset('sandbox'), count: 30 });
  const { actors } = s.duel;
  const idle = { x: 0, y: 0 };
  s.player.z = -9.95;
  step(s, idle, 1/60);
  assert.ok(actors.every(a => !a.duel.brain));
  commandArcade(s, {type: 'select', kind: 'pad'});
  commandArcade(s, {type: 'down'});
  commandArcade(s, {type: 'up'});
  let tagged = false;
  for (let i = 0; i < 220; i++) {
    step(s, i === 0 ? {...idle, event:'clash'} : idle, 1/60);
    assert.ok(actors.filter(a => a.duel.brain?.target === -1).length <= 1);
    assert.ok(actors.filter(a => a.duel.action).length <= 4);
    tagged ||= s.duel.effects.some(e => e.author >= 0 && e.result === 'hit' && e.target >= 0 &&
      actors[e.author].faction !== actors[e.target].faction);
  }
  assert.ok(tagged);
});
