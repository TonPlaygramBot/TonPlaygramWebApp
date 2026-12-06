import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetWorld } from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import { ROYALE_ORBIT, createRoyaleInsertion, selectRoyaleDropTarget } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleInsertion.mjs';

const world = new StreetWorld(undefined, true, 'royale-local-3d');
const routes = world.royaleRoofStairs;
const position = (p) => ({ ...p });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const nearDrop = (roof) => Math.hypot(
  (roof.x - ROYALE_ORBIT.x) / ROYALE_ORBIT.rx,
  (roof.z - ROYALE_ORBIT.z) / ROYALE_ORBIT.rz
) <= .93;

test('fictional exterior stairs add flat-roof routes within the selectable Battle Royale drop area', () => {
  assert.ok(routes.length >= 70, 'retain the 51 previous routes and fill city gaps');
  assert.ok(routes.length <= 80, 'bounded geometry budget');
  assert.equal(new Set(routes.map(route => route.buildingId)).size, routes.length);
  const inner = routes.filter(route => nearDrop(route.roof));
  assert.ok(inner.length >= 6, 'roof exits extend beyond the previous five in the selectable area');
  assert.ok(inner.some(route => route.sideRun), 'compact rear/side run fits the dense center');
  const reachable = inner.filter(({ roof }) => {
    const insertion = createRoyaleInsertion(world);
    return selectRoyaleDropTarget(insertion,
      .5 + (roof.x - ROYALE_ORBIT.x) / (2 * ROYALE_ORBIT.rx),
      .5 + (roof.z - ROYALE_ORBIT.z) / (2 * ROYALE_ORBIT.rz));
  });
  assert.ok(reachable.length >= 6, 'flight accepts actual mapped stair rooftops as reachable drop pins');
  assert.equal(new StreetWorld(undefined, true, 'street-career').royaleRoofStairs.length, 0);
});

test('a real game capsule walks from ground to each roof and back without a jump or teleport', () => {
  for (const route of routes) {
    const p = position(route.start);
    assert.ok(world.clearance(p, 1.78), route.id);
    const path = route.turn ? [...route.treads.slice(0, -1), route.turn, route.treads.at(-1)] : route.treads;
    for (const target of [...path, route.roof]) {
      world.move(p, target.x - p.x, target.z - p.z, 1.78, .28);
      assert.ok(distance(p, target) < .25, route.id);
      assert.ok(p.y >= target.y - .26 && p.y <= target.y + .41, route.id);
    }
    assert.ok(Math.abs(p.y - route.roof.y) < .035, route.id);
    for (const target of [...path].reverse().concat(route.start)) {
      world.move(p, target.x - p.x, target.z - p.z, 1.78, .28);
      const support = world.surface(p.x, p.z, p.y + .03);
      assert.ok(distance(p, target) < .25, route.id);
      assert.ok(support >= p.y - .65, route.id + ' has an excessive step down');
      p.y = support;
    }
    assert.ok(Math.abs(p.y - route.start.y) < .2, route.id);
  }
});

test('new metal handrails block side exit but not the tread center', () => {
  const guarded = routes.filter(route => route.solids.length > route.treads.length);
  assert.ok(guarded.length >= 25);
  for (const route of guarded) {
    const t = route.treads[Math.floor(route.treads.length / 2)];
    assert.ok(world.clearance({ ...t, y: t.y + .37 }, 1.78), route.id);
    for (const side of [-1, 1]) assert.equal(world.clearance({
      x: t.x + t.ux * .97 * side, z: t.z + t.uz * .97 * side, y: t.y
    }, 1.78), false, route.id);
  }
});
