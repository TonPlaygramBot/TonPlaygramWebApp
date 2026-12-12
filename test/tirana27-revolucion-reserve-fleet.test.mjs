import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collide } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { begin } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { districts, toWorld } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { keepInLane } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';
import {
  createTrucks, moveTrucks, nextTruck, previewTrucks, refillSpan, retireTruck, supplyWave
} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

const civic = [0, 4, 5];
test('sessions choose the local fleet without carrying festival markings into a restart, story or practice', () => {
  for (const mode of ['free','sandbox']) {
    for (const district of districts.keys()) {
      const config = {...preset(mode), district};
      const first = begin(0, false, config);
      assert.deepEqual(first.trucks, createTrucks(0, district));
      first.trucks[0].colour = 3;
      assert.ok(begin(0, false, config).trucks.every(t => !t.colour));
    }
  }
  assert.equal(begin(0, false, {...preset('sandbox'), practice:'panel'}).trucks.length, 2);
  assert.equal(begin(0).trucks.length, 2);
  assert.equal(begin(0, true).trucks.length, 0);
});

test('large civic gatherings add a second white and black pair, other streets and gallery keep two', () => {
  for (const i of districts.keys()) {
    const trucks = createTrucks(0, i);
    assert.equal(trucks.length, civic.includes(i) ? 4 : 2);
    assert.equal(new Set(trucks.map(t => t.id)).size, trucks.length);
    assert.deepEqual(trucks.map(t => t.model), civic.includes(i)
      ? ['black', 'white', 'white', 'black'] : ['black', 'white']);
    assert.equal(trucks.filter(t => !t.reserveUnit).length, 2);
  }
  for (let stage = 0; stage < 5; stage++) {
    assert.equal(createTrucks(stage).length, 2);
    assert.equal(previewTrucks(stage).length, 2);
  }
});

test('reserve vehicles cannot become duplicate sources or inherit a refill cycle', () => {
  const trucks = createTrucks(0, 0).reverse();
  const reserve = trucks.filter(t => t.reserveUnit);
  const snapshot = structuredClone(reserve);
  assert.equal(nextTruck(reserve), undefined);
  assert.equal(retireTruck(reserve, []), undefined);
  for (const t of reserve) assert.equal(supplyWave(t, 1, 1), false);
  for (let n = 0; n < 2; n++) {
    const active = nextTruck(trucks);
    assert.ok(!active.reserveUnit);
    supplyWave(active, 3, 3);
  }
  assert.equal(nextTruck(trucks), undefined);
  for (const dt of [4, 9, 4]) moveTrucks(trucks, dt);
  assert.ok(trucks.every(t => t.state === 'parked' && t.water === 1 && t.z === t.homeZ));
  assert.deepEqual(reserve, snapshot);
  assert.ok(!retireTruck(trucks, [{type:'water', source:'black'}]).reserveUnit);
  assert.deepEqual(reserve, snapshot);
});

test('each full vehicle footprint and visible refill run fits the city with a clear centre aisle', () => {
  for (const district of civic) {
    const trucks = createTrucks(0, district);
    for (const truck of trucks) {
      const c = Math.cos(truck.yaw), s = Math.sin(truck.yaw);
      const span = refillSpan(truck);
      const other = trucks.find(t => t !== truck && t.x * truck.x > 0);
      assert.ok(Math.abs(truck.homeZ - span - other.homeZ) > 8);
      for (let travel = 0; travel <= span; travel += .5) {
        for (let dx = -1.28; dx <= 1.28; dx += .64) {
          for (let dz = -3.5; dz <= 3.5; dz += .5) {
            const x = truck.x + c * dx + s * dz;
            const z = truck.z - travel - s * dx + c * dz;
            assert.ok(Math.abs(x) > 6.5);
            assert.equal(collide(toWorld(district, {x,z}), .15), false, district + ' · ' + truck.id);
          }
        }
      }
      for (let z = truck.z - 6; z <= truck.z + 6; z += .125) {
        const p = { x: Math.sign(truck.x) * 9, z };
        keepInLane(p, 0, trucks);
        const u = (p.x - truck.x)*c - (z - truck.z)*s;
        const v = (p.x - truck.x)*s + (z - truck.z)*c;
        assert.ok(Math.hypot(Math.max(0, Math.abs(u)-1.28), Math.max(0, Math.abs(v)-3.5)) >= .45);
        for (const x of [-6,0,6]) {
          const centre = {x,z};
          keepInLane(centre, 0, trucks);
          assert.equal(centre.x, x);
        }
      }
    }
  }
});

test('a hidden primary opens its own bay without removing the second collider on that side', () => {
  const trucks = createTrucks(0, 0);
  const [front,, rear] = trucks;
  front.state = 'refill';
  const point = {x:-9,z:front.z};
  keepInLane(point, 0, trucks);
  assert.equal(point.x, -8.7);
  point.z = rear.z;
  keepInLane(point, 0, trucks);
  assert.equal(point.x, -6.05);
  rear.offStreet = true;
  point.x = -9;
  keepInLane(point, 0, trucks);
  assert.equal(point.x, -8.7);
});
