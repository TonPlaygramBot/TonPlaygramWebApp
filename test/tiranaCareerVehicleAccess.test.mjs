import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, FREE_ROAM } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { StreetSimulation } from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import { StreetWorld } from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import { carPoint, entryPoint, exitPoint, vehicleAnchors } from '../webapp/src/games/tiranastreets-november/street-career/vehicleCore.mjs';

const car = { id: 'sedan', model: 'sedan', x: 0, z: 0, heading: 0, speed: 0 };
const state = () => ({ cars: [car], traffic: [], units: [] });
const world = { surface: () => .08, clearance: () => true, clear: () => true };

test('live rotated bus and rival footprints block the passage even far from their centres', () => {
  const s = state();
  const bus = { id: 'bus', model: 'tirana-bus', x: -2.4, z: 6, heading: 0 };
  s.traffic.push(bus);
  assert.equal(entryPoint(s, car, world, 0), null);
  assert.ok(exitPoint(s, car, world).x > 0, 'use the other door');
  s.rival = { ...car, id: 'rival', x: 4.1, heading: Math.PI / 2 };
  assert.equal(exitPoint(s, car, world), null);
  bus.heading = Math.PI / 2;
  assert.ok(exitPoint(s, car, world).x < 0, 'rotated bus clears the left door');
});

test('the full door path is checked and a blocked van exits beside its actual door', () => {
  const s = state();
  const van = { ...car, forceVehicle: 'fnsh-van', w: 2.2, d: 5.5, heading: Math.PI / 2 };
  s.cars = [van];
  const left = exitPoint(s, van, world);
  assert.ok(left.z > 0);
  assert.ok(Math.abs(left.x + 1.2) < 1e-6);
  // A narrow obstruction at the sill does not cover the nominal landing.
  s.units.push({ ...car, id: 'bike', w: .4, d: .4, x: -1.2, z: 1.16 });
  assert.ok(exitPoint(s, van, world).z < 0);
});

test('a drop, invalid floor or steep edge must not teleport a driver below the road', () => {
  const s = state();
  for (const floor of [-1, NaN, .7]) {
    const edge = { ...world, surface: x => x < 0 ? floor : .2 };
    assert.equal(entryPoint(s, car, edge, 0), null);
    assert.ok(exitPoint(s, car, edge).x > 0);
  }
});

function boarding() {
  const s = createState([{ id: 'local', name: 'Turi' }], FREE_ROAM.id, 'solo');
  const sim = new StreetSimulation(s, new StreetWorld([], false));
  const target = s.cars.find(c => c.id === 'car-local');
  const door = vehicleAnchors(target).doors[0];
  const from = carPoint(target, { ...door, x: door.x - .62 });
  const to = carPoint(target, door);
  const yaw = Math.atan2(from.x - to.x, from.z - to.z);
  Object.assign(sim.player, { x: from.x, z: from.z, heading: yaw });
  Object.assign(sim.body, { y: from.y, yaw, pitch: -.65, grounded: true });
  sim.resume();
  assert.equal(sim.execute('interact', target.id), true);
  return { s, sim, target, to };
}

test('a vehicle moving out of reach interrupts entry before Turi can be dragged after it', () => {
  const { sim, target } = boarding();
  const before = [sim.player.x, sim.player.z];
  target.x += 8;
  sim.step(1 / 60);
  assert.equal(sim.body.action, null);
  assert.equal(sim.body.interaction, 'free');
  assert.deepEqual([sim.player.x, sim.player.z], before);
  assert.ok(!sim.player.carId && !target.driver);
});

test('a door blocked on the final tick cancels boarding without stealing the seat', () => {
  const { sim, s, target, to } = boarding();
  const action = sim.body.action;
  Object.assign(sim.player, { x: to.x, z: to.z });
  assert.ok(sim.boardingDoor(target, action.side));
  s.elapsed = action.start + action.duration;
  s.cars.push({ ...car, id: 'late-arrival', x: to.x, z: to.z });
  assert.equal(sim.boardingDoor(target, action.side), null);
  sim.afterLife(s, 1 / 60);
  assert.equal(sim.body.interaction, 'free');
  assert.equal(sim.body.action, null);
  assert.ok(!sim.player.carId && !target.driver);
  assert.ok(!sim.events.some(e => e.kind === 'enter'));
});
