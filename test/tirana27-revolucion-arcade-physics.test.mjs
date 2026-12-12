import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearPath, sweep } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { createTrucks } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

const point = (x, z, y = 1) => ({ x, y, z });
const pose = (guard = 0, facing = Math.PI) => ({ guard, facing, fall: 0 });
const npc = (id, faction, x, z) => ({ id, faction, x, z, duel: pose() });
const arena = (...actors) => ({
  player: { x: 0, z: 0 },
  trucks: [],
  duel: { player: pose(0, 0), actors }
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b);

test('a thin glass panel stops a sweep before an actor, in either direction', () => {
  const s = arena(npc(0, 'police', 0, -5.3));
  const from = point(0, 0), to = point(0, -6);
  const pane = { minX: -1, maxX: 1, minY: 0, maxY: 1.5, minZ: -2, maxZ: -2, material: 'glass' };
  s.duel.walls = [{ ...pane, minZ: -5, maxZ: -4, material: 'wall' }, pane];
  const before = structuredClone(s);
  const hit = sweep(s, from, to, .08, -1);
  near(hit.t, (2 - .08) / 6);
  near(hit.z, -1.92);
  assert.equal(hit.material, 'glass');
  assert.equal(hit.target, null);
  assert.equal(clearPath(s, from, to), false);
  assert.equal(clearPath(s, to, from), false);
  assert.equal(clearPath(s, point(0, 0, 2), point(0, -6, 2)), true);
  assert.equal(clearPath(s, point(2, 0), point(2, -6)), true);
  assert.equal(sweep(s, point(0, -3), point(0, -2)).t, 1);
  assert.equal(sweep(s, point(0, -3), point(0, -6)).material, 'wall');
  assert.deepEqual(s, before);
});

test('the first visible opposing body wins independently of array order and team', () => {
  const hidden = { ...npc(8, 'police', 0, -1), visible: false };
  const held = { ...npc(9, 'police', 0, -1.5), held: true };
  const s = arena(npc(7, 'police', 0, -6), npc(4, 'marcher', 0, -2), npc(2, 'police', 0, -4), held, hidden);
  const from = point(0, 0), to = point(0, -7);
  assert.equal(sweep(s, from, to).target, 2);
  assert.equal(clearPath(s, from, to), true);
  s.duel.actors[2].hidden = true;
  assert.equal(sweep(s, from, to).target, 7);
  s.duel.actors[0].state = 'surrender';
  assert.equal(sweep(s, from, to), null);
  s.session = { police: true };
  assert.equal(sweep(s, from, to), null); // Legacy flags cannot change Turi's faction.
  s.duel.actors[2].hidden = false;
  assert.equal(sweep(s, point(0, -4), from, 0, 2).target, 4);
  assert.equal(sweep(s, point(0, -1.4), point(0, 1), .1, 2).target, -1);
  assert.equal(sweep(s, point(0, -4), to, .05, 2), null);
  s.duel.player.guard = 1;
  const guarded = sweep(s, point(0, -1.4), point(0, 1), .1, 2);
  assert.equal(guarded.target, -1);
  assert.equal(guarded.material, 'shield');
});

test('a raised panel moves with its owner and uses the current animation facing', () => {
  const actor = npc(0, 'police', 0, -3);
  actor.duel.guard = 1;
  const s = arena(actor);
  const from = point(0, 0), to = point(0, -6);
  const front = sweep(s, from, to);
  assert.equal(front.material, 'shield');
  assert.equal(front.target, 0);
  const rear = sweep(s, to, from);
  assert.equal(rear.material, 'body');
  actor.duel.facing = Math.PI / 2;
  assert.equal(sweep(s, from, to).material, 'body');
  assert.equal(sweep(s, point(2, -3), point(-2, -3)).material, 'shield');
  actor.duel.facing = Math.PI;
  actor.duel.guard = 0;
  assert.ok(sweep(s, from, to).t > front.t);

  // Neither end position intersects the path. The two motions cross mid-tick.
  actor.duel.guard = 1;
  actor.x = 1.6;
  actor.duel.prevX = -1.6;
  const moved = sweep(s, from, point(0, -5.2));
  assert.equal(moved.material, 'shield');
  assert.ok(moved.t > .45 && moved.t < .55);
  actor.duel.guard = 0;
  assert.equal(sweep(s, from, to).material, 'body');
  actor.duel.prevX = actor.x;
  assert.equal(sweep(s, from, to), null);
});

test('height, fall and a vertical sweep agree with the selected collider', () => {
  const actor = npc(0, 'police', 0, -3);
  const s = arena(actor);
  actor.duel.guard = 1;
  assert.equal(sweep(s, point(0, 0, 2), point(0, -6, 2)), null);
  actor.duel.fall = .55;
  assert.equal(sweep(s, point(0, 0), point(0, -5)), null);
  assert.equal(sweep(s, point(0, 0, .4), point(0, -5, .4)).material, 'body');
  const down = sweep(s, point(0, -3, 2), point(0, -3, -1), .1);
  assert.equal(down.material, 'body');
  assert.equal(down.dx, 0);
  assert.equal(down.dz, 0);
  const initial = point(0, -3, .4);
  assert.equal(sweep(s, initial, initial).t, 0);
  assert.equal(sweep(s, point(0, -3, 3), point(0, -3, 3)), null);
});

test('vehicle contacts respect both truck transforms and their refill lifecycle', () => {
  for (const truck of createTrucks(0)) {
    const s = arena();
    s.trucks.push(truck);
    const local = (x, y, z) => point(truck.x + Math.cos(truck.yaw) * x + Math.sin(truck.yaw) * z,
      truck.z - Math.sin(truck.yaw) * x + Math.cos(truck.yaw) * z, y);
    const from = local(0, 2.3, -6), to = local(0, 2.3, -1);
    const pane = sweep(s, from, to, .08);
    assert.equal(pane.material, 'glass');
    assert.equal(pane.target, null);
    assert.equal(sweep(s, local(0, 1, -6), local(0, 1, -1)).material, 'metal');
    assert.equal(clearPath(s, from, to), false);
    assert.equal(clearPath(s, local(0, 5, -6), local(0, 5, -1)), true);
    truck.state = 'refill';
    assert.equal(clearPath(s, from, to), true);
    truck.state = 'returning';
    assert.equal(clearPath(s, from, to), false);
    truck.offStreet = true;
    assert.equal(sweep(s, from, to), null);
  }
});

test('street edges, asphalt and contact coordinates stay in the same frame', () => {
  const s = arena();
  const floor = sweep(s, point(0, 0, 2.2), point(3, -4, -1.8), .2);
  assert.equal(floor.material, 'asphalt');
  assert.equal(floor.target, null);
  near(floor.t, .5);
  near(floor.y, .2);
  near(floor.x, 1.5);
  near(floor.z, -2);
  near(floor.dx, .6);
  near(floor.dz, -.8);
  for (const to of [point(-9, 0), point(9, 0), point(0, -74), point(0, 4)]) {
    const contact = sweep(s, point(0, 0), to);
    assert.equal(contact.material, 'wall');
    assert.ok(contact.t > 0 && contact.t < 1);
    assert.equal(clearPath(s, point(0, 0), to), false);
  }
});

test('matching motion of a tag and the cast preserves contact time across 200 actors', () => {
  const actors = Array.from({ length: 200 }, (_, i) => npc(i, 'police', i % 10 - 4.5, -4 - Math.floor(i / 10)));
  const s = arena(...actors);
  for (const a of actors) {
    a.duel.prevX = a.x;
    a.duel.prevZ = a.z;
    a.duel.guard = a.id % 2;
  }
  const from = point(.5, 0), to = point(.5, -25);
  for (let i = 0; i < 10; i++) {
    from.x = to.x = actors[i].duel.prevX;
    const base = sweep(s, from, to, .15);
    assert.equal(base.target, i);
    for (const a of actors) {
      a.x += .5;
      a.z -= .4;
    }
    const shifted = sweep(s, from, point(to.x + .5, to.z - .4), .15);
    assert.equal(shifted.target, i);
    assert.equal(shifted.material, base.material);
    near(shifted.t, base.t);
    for (const a of actors) {
      a.x = a.duel.prevX;
      a.z = a.duel.prevZ;
    }
  }
});

test('chalk uses the surface orientation for glancing contacts', () => {
  const s = arena();
  const side = sweep(s, point(7, 0), point(10, -2), .1);
  near(side.nx, 1);
  near(side.nz, 0);
  const a = npc(0, 'police', 0, -2);
  a.duel = pose(1, Math.PI + .25);
  s.duel.actors.push(a);
  const block = sweep(s, point(0, 0), point(0, -3), .1);
  assert.equal(block.material, 'shield');
  near(block.nx, Math.sin(.25));
  near(block.nz, -Math.cos(.25));
  s.duel.actors.length = 0;
  s.trucks.push({model:'black',x:0,z:-4,yaw:Math.PI/4});
  const corner = sweep(s, point(0, 0), point(0, -4), .1);
  assert.equal(corner.material, 'metal');
  near(corner.nx, Math.SQRT1_2);
  near(corner.nz, -Math.SQRT1_2);
});
