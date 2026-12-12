import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { finishArcade, pose, prepareArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { applySurgeZone } from '../webapp/src/games/tiranastreets-november/revolucion/surgeZone.mjs';

const ring = (overrides = {}) => ({
  id:1, author:-1, kind:'flare', x:0, y:.015, z:0, radius:1.8, age:0, life:3.2, ...overrides
});
const idle = {x:0, y:0, sprint:false, action:false};
const wall = x => ({minX:x, maxX:x+.05, minY:0, maxY:2, minZ:-3, maxZ:3, material:'glass'});

test('Turi retains control and recovers in-place before the ring expires in all three modes', () => {
  for (const mode of [null, 'free', 'sandbox']) {
    const s = begin(0, false, mode && preset(mode));
    const d = s.duel, p = d.player;
    d.engaged = true;
    d.zones.push(ring(), ring({id:2,x:.2}));
    const at = { ...s.player };
    finishArcade(s, tick);
    assert.equal(s.stamina, 93);
    assert.ok(p.reaction > 0 && p.slow > 0);
    assert.deepEqual(s.player, at);
    assert.match(d.message, /Ngadalësim/);
    const input = { ...idle, x:1 };
    const speed = prepareArcade(s, input, tick).x;
    assert.ok(speed > 0 && speed < 1);
    for (let i = 0; i < 40; i++) finishArcade(s, tick);
    assert.equal(p.slow, 0);
    assert.equal(p.reaction, 0);
    assert.equal(prepareArcade(s, input, tick).x, 1);
    assert.equal(s.stamina, 93);
    assert.equal(d.zones.length, 2);
    for (let i = 0; i < 170; i++) step(s, idle, tick);
    assert.equal(d.zones.length, 0);
    assert.equal(p.surge, undefined);
    assert.equal(p.health, 100);
    assert.equal(p.balance, 100);
    assert.equal(s.outcome, '');
  }
});

test('leaving the surface cancels the pace effect, with no second pulse on re-entry or chain overlap', () => {
  const s = begin(0);
  const d = s.duel, p = d.player;
  d.engaged = true;
  d.zones.push(ring());
  finishArcade(s, tick);
  s.player.level = 1;
  finishArcade(s, tick);
  assert.equal(p.slow, 0);
  s.player.level = 0;
  for (let i = 0; i < 300; i++) {
    if (i === 130) d.zones.push(ring({id:2}));
    finishArcade(s, tick);
    assert.equal(p.slow, 0);
    assert.equal(s.stamina, 93);
    assert.equal(p.stun, 0);
    assert.equal(p.fall, 0);
  }
  for (let i = 0; i < 30; i++) finishArcade(s, tick);
  s.stamina = 9;
  d.zones.push(ring({id:3}));
  finishArcade(s, tick);
  assert.equal(s.stamina, 8);
  assert.ok(p.reaction > 0);
});

function fixture() {
  const a = {id:0, x:.6, z:0, faction:'marcher', duel:pose(0)};
  const s = {player:{x:-5,z:0}, trucks:[], duel:{actors:[a], zones:[ring({x:-.6})], walls:[]}};
  return {s, a};
}

test('no effect beyond the circle, through cover, on a different surface, or from dormant and cosmetic fields', () => {
  for (const options of [{x:-1.3}, {y:.65}, {age:-1}, {age:3.2}, {radius:0},
    {cosmetic:true}, {kind:'bloom'}, {kind:undefined}, {wall:true}, {bin:true}, {paused:true}]) {
    const {s, a} = fixture();
    if (options.wall) s.duel.walls.push(wall(0));
    else if (options.paused) s.paused = true;
    else if (options.bin) {
      s.duel.obstacles = [{x:0,z:0,active:true}];
      a.x = .85;
      s.duel.zones[0].x = -.85;
    }
    else Object.assign(s.duel.zones[0], options);
    const before = structuredClone(a);
    applySurgeZone(s, a, a.duel, tick);
    assert.deepEqual(a, before);
  }
});

test('sidesteps are deterministic and sweep against walls, the kerb and other characters', () => {
  function simulate(id, obstacle) {
    const {s,a} = fixture();
    a.id = id;
    if (id) a.faction = 'police';
    if (obstacle === 'wall') s.duel.walls.push(wall(1.12));
    if (obstacle === 'peer') s.player = {x:1.5, z:0};
    if (obstacle === 'edge') { a.x = 8.2; s.duel.zones[0].x = 7.1; }
    for (let i = 0; i < 36; i++) applySurgeZone(s, a, a.duel, tick);
    assert.equal(a.duel.stamina, 93);
    assert.equal(a.duel.health, 100);
    assert.equal(a.duel.stun, 0);
    assert.equal(a.duel.fall, 0);
    return a;
  }
  const first = simulate(0), second = simulate(1);
  assert.deepEqual(first, simulate(0));
  assert.ok(first.x > .9 && first.z > .2);
  assert.equal(first.x, second.x);
  assert.equal(first.z, -second.z);
  assert.ok(simulate(0, 'wall').x <= 1.12-.32);
  const peer = simulate(0, 'peer');
  assert.ok(Math.hypot(peer.x - 1.5, peer.z) >= .72);
  assert.ok(simulate(1, 'edge').x <= 8.7-.32);
});

test('practice, contact and recovery animations keep ownership of their positions', () => {
  for (const condition of ['practice','contact','recover']) {
    const {s,a} = fixture();
    if (condition === 'practice') s.duel.partner = a.id;
    if (condition === 'contact') s.contact = { ownerId:a.id };
    if (condition === 'recover') a.state = 'recover';
    applySurgeZone(s, a, a.duel, tick);
    assert.deepEqual([a.x, a.z], [.6, 0]);
    assert.equal(a.duel.stamina, 93);
  }
});

test('Story members return to their moving formation while free actors take independent steps', () => {
  for (const mode of [null, 'free']) {
    const s = begin(0, false, mode && preset(mode));
    const control = begin(0, false, mode && preset(mode));
    const a = s.duel.actors[6], b = control.duel.actors[6];
    s.duel.engaged = control.duel.engaged = true;
    s.duel.zones.push(ring({x:a.x, z:a.z+.5}));
    const distance = () => Math.hypot(a.x - b.x, a.z - b.z);
    for (let i = 0; i < 42; i++) {
      step(s, idle, tick);
      step(control, idle, tick);
      if (i === 15) {
        assert.ok(distance() > .2);
        assert.ok(a.duel.reaction && a.duel.slow);
        assert.ok(a.stamina < b.stamina);
      }
    }
    if (mode === 'free') assert.ok(distance() > .2);
    else assert.equal(distance(), 0);
    assert.equal(a.duel.health, b.duel.health);
    assert.equal(a.duel.reaction, 0);
    assert.equal(a.duel.slow, 0);
  }
});
