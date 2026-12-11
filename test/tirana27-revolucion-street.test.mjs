import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collide } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { begin, chapters, distance, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { routeFor } from '../webapp/src/games/tiranastreets-november/revolucion/route.mjs';
import { keepInLane, parkingFor, shieldReadiness } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';
import { assemblyZ, vehicleZ, createFormation, unitSizes } from '../webapp/src/games/tiranastreets-november/revolucion/formation.mjs';

const halfWidth = 2.55 / 2, halfLength = 7 / 2;
function transform({ x, z, yaw }, dx, dz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: x + c * dx + s * dz, z: z - s * dx + c * dz };
}

function clearance(truck, point) {
  const { x, z } = transform({ x: 0, z: 0, yaw: -truck.yaw }, point.x - truck.x, point.z - truck.z);
  return Math.hypot(Math.max(0, Math.abs(x) - halfWidth), Math.max(0, Math.abs(z) - halfLength));
}

test('both parked trucks fit the mapped street and leave room for the group', () => {
  for (const [stage, chapter] of chapters.entries()) {
    const trucks = parkingFor(stage);
    assert.deepEqual(trucks.map(t => t.model).sort(), ['black', 'white']);
    assert.ok(trucks[0].x < 0 && trucks[1].x > 0);
    for (const truck of trucks) {
      for (const dx of [-halfWidth, halfWidth]) {
        for (const dz of [-halfLength, halfLength]) {
          const corner = transform(truck, dx, dz);
          assert.equal(collide(transform(routeFor(stage), corner.x, corner.z), .15), false, chapter.place);
        }
      }
      const side = Math.sign(truck.x);
      for (let z = 3; z >= -72; z -= .25) {
        const edge = { x: side * 9, z };
        keepInLane(edge, stage);
        assert.ok(clearance(truck, edge) >= .45, chapter.place);
      }
      const end = Math.abs(Math.cos(truck.yaw)) * halfLength + Math.abs(Math.sin(truck.yaw)) * halfWidth;
      assert.ok(truck.z - end > assemblyZ + .45, chapter.place);
    }
  }
});

test('every group stays on the shared map, clear of Turi, objectives and parked cars', () => {
  for (const [stage, chapter] of chapters.entries()) {
    const formation = createFormation(unitSizes[stage]);
    for (const rows of [1, 2, 3]) {
      for (let i = 0; i < 70; i++) formation.update(rows, .1);
      for (const member of formation.members) {
        const z = assemblyZ + member.z;
        assert.ok(z < -72.8 && z > vehicleZ + 3, chapter.place);
        assert.equal(collide(transform(routeFor(stage), member.x, z), .45), false, chapter.place);
        for (const stop of chapter.stops) {
          assert.ok(distance({ x: member.x, z }, stop) > 4.5, stop.label);
        }
      }
    }
  }
});

test('the path from spawn through every objective stays inside the walking lane', () => {
  for (const [stage, chapter] of chapters.entries()) {
    let from = { x: 0, z: 0 };
    for (const stop of chapter.stops) {
      const count = Math.ceil(distance(from, stop) / .5);
      for (let i = 0; i <= count; i++) {
        const x = from.x + (stop.x - from.x) * i / count;
        const z = from.z + (stop.z - from.z) * i / count;
        const point = { x, z };
        keepInLane(point, stage);
        assert.deepEqual(point, { x, z }, stop.label);
        for (const truck of parkingFor(stage)) assert.ok(clearance(truck, point) >= .45, stop.label);
      }
      from = stop;
    }
  }
});

test('Turi and Era share the same boundary beside each truck', () => {
  for (const truck of parkingFor(1)) {
    const s = begin(1);
    const point = { x: Math.sign(truck.x) * 9, z: truck.z };
    Object.assign(s.player, point);
    Object.assign(s.companion, point);
    keepInLane(point, s.stage);
    assert.ok(clearance(truck, point) >= .45);
    step(s, { x: 0, y: 0, action: false, sprint: false }, 1 / 60);
    for (const { x, z } of [s.player, s.companion]) assert.deepEqual({ x, z }, point);
  }
});

test('the shield animation blends smoothly with local distance', () => {
  assert.equal(shieldReadiness(0), 1);
  assert.equal(shieldReadiness(2.5), 1);
  assert.ok(shieldReadiness(2.55) > .999 && shieldReadiness(5.95) < .001);
  assert.equal(shieldReadiness(6), 0);
  assert.equal(shieldReadiness(30), 0);
  let previous = 1;
  for (let i = 1; i <= 70; i++) {
    const value = shieldReadiness(2.5 + i / 20);
    assert.ok(value < previous && previous - value < .03);
    previous = value;
  }
});
