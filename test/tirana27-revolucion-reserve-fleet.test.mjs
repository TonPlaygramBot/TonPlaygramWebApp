import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CITY_COMPLETION } from '../webapp/src/games/tirana-city-completion/data.mjs';
import { SOLO_SIGNAL_FIXTURES, onCarriageway } from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';
import { supplySites } from '../webapp/src/games/tiranastreets-november/revolucion/streetSupplies.mjs';
import { collide } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { begin } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { districts, toWorld } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { keepInLane } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';
import {
  createTrucks, moveTrucks, nextTruck, previewTrucks, refillSpan, retireTruck, supplyWave
} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

const paired = [0, 1, 5];
test('sessions choose the local fleet without carrying festival markings into a restart, story or practice', () => {
  for (const mode of ['free','sandbox']) {
    for (const district of districts.keys()) {
      const config = {...preset(mode), district};
      const first = begin(0, false, config);
      assert.deepEqual(first.trucks, createTrucks(0, district, mode==='free'));
      first.trucks[0].colour = 3;
      assert.ok(begin(0, false, config).trucks.every(t => !t.colour));
    }
  }
  assert.equal(begin(0, false, {...preset('sandbox'), practice:'panel'}).trucks.length, 2);
  assert.equal(begin(0).trucks.length, 2);
  assert.equal(begin(0, true).trucks.length, 0);
});

test('reserve counts match available bays and the gallery keeps its original pair', () => {
  for (const i of districts.keys()) {
    const trucks = createTrucks(0, i);
    assert.equal(trucks.length, paired.includes(i) ? 4 : i === 2 || i === 4 ? 3 : 2);
    assert.equal(new Set(trucks.map(t => t.id)).size, trucks.length);
    assert.deepEqual(trucks.map(t => t.model), paired.includes(i)
      ? ['black', 'white', 'white', 'black'] : i === 2 ? ['black', 'white', 'black'] : i === 4 ? ['black','white','white'] : ['black', 'white']);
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
  for (const district of districts.keys()) {
    const trucks = createTrucks(0, district);
    for (const truck of trucks) {
      const c = Math.cos(truck.yaw), s = Math.sin(truck.yaw);
      const span = refillSpan(truck);
      const other = trucks.find(t => t !== truck && t.x * truck.x > 0);
      if (other) assert.ok(Math.hypot(truck.x-other.x,truck.homeZ-span-other.homeZ)>8);
      for (let travel = 0; travel <= span; travel += .5) {
        for (let dx = -1.28; dx <= 1.28; dx += .64) {
          for (let dz = -3.5; dz <= 3.5; dz += .5) {
            const x = truck.x + c * dx + s * dz;
            const z = truck.z - travel - s * dx + c * dz;
            // The Bush cab is on the carriageway itself. The centre footpath stays clear.
            assert.ok(Math.abs(x) > (district===4 ? .5 : 6.5));
            assert.equal(collide(toWorld(district, {x,z}), .15), false, district + ' · ' + truck.id);
          }
        }
      }
      for (let z = truck.z - 6; z <= truck.z + 6; z += .125) {
        const p = { x: Math.sign(truck.x) * 9, z };
        keepInLane(p, 0, trucks);
        const u = (p.x - truck.x)*c - (p.z - truck.z)*s;
        const v = (p.x - truck.x)*s + (p.z - truck.z)*c;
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

test('boulevard additions fit the road and leave fixtures, parked karts and pickups accessible', () => {
  const fixtures = [
    ...CITY_COMPLETION.trees, ...CITY_COMPLETION.shrubs,
    ...CITY_COMPLETION.fixtures, ...SOLO_SIGNAL_FIXTURES
  ];
  for (const district of [1, 2]) {
    const s = begin(0, false, {...preset('free'), district});
    const active=s.trucks.slice(0,2);
    assert.deepEqual(active.map(t=>t.model),createTrucks(0).map(t=>t.model));
    assert.ok(active.every(t=>!t.reserveUnit && t.yaw===Math.PI));
    assert.ok(Math.abs(active[0].z-active[1].z)<2);
    for (const truck of active) {
      for (const dx of [-1.28, 1.28]) for (const dz of [-3.5, 3.5]) {
        const corner=toWorld(district,{x:truck.x+dx,z:truck.z+dz});
        assert.ok(onCarriageway(corner.x,corner.z),district+' '+truck.id+' tyre over kerb');
      }
    }
    const reserve = s.trucks.filter(t => t.reserveUnit);
    assert.equal(reserve.length, district === 1 ? 2 : 1);
    for (const truck of reserve) {
      assert.equal(truck.yaw, Math.PI);
      if (district === 2) assert.ok(truck.x > 0, 'leave the cycle strip clear');
      assert.equal(refillSpan(truck), 0);
      assert.equal(supplyWave(truck, 1, 1), false);
      const centre = toWorld(district, truck);
      const away = p => Math.hypot(p.x - centre.x, p.z - centre.z);
      assert.ok(fixtures.every(p => away(p) > 5));
      assert.ok(s.tour.ride.parked.every(p => away(p) > 6));
      for (const item of [...s.gearPickups, ...supplySites[district]]) {
        const dx = Math.max(0, Math.abs(item.x - truck.x) - 1.28);
        const dz = Math.max(0, Math.abs(item.z - truck.z) - 3.5);
        assert.ok(Math.hypot(dx, dz) >= 1.15);
      }
      for (const dx of [-1.28, 1.28]) for (const dz of [-3.5, 3.5]) {
        const corner = toWorld(district, {x:truck.x+dx, z:truck.z+dz});
        assert.ok(onCarriageway(corner.x, corner.z));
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
