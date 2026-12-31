import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetWorld, rayBox } from './spatialCore.mjs';
import { vehicleSize } from '../shared/trafficSimulation.mjs';
import { groundHeight } from '../../tirana-east/terrainCore.mjs';
import { ThrowableSimulation } from './ThrowableSimulation.mjs';

const world = new StreetWorld([], false);

// Independent exhaustive reference. Keep the old fleet order and test
// every oriented box, including the ones the fast path should skip.
function exhaustive(a, d, max, fleet, ignore) {
  let { distance, objectId } = world.cast(a, d, max);
  for (const car of fleet) {
    if (car.id === ignore) continue;
    const { width, length } = vehicleSize(car);
    const c = Math.cos(car.heading), s = Math.sin(car.heading);
    const x = a.x - car.x, z = a.z - car.z;
    const t = rayBox(
      { x: x*c-z*s, y: a.y-groundHeight(car.x, car.z), z: x*s+z*c },
      { x: d.x*c-d.z*s, y: d.y, z: d.x*s+d.z*c },
      { min: { x: -width/2, y: 0, z: -length/2 },
        max: { x: width/2, y: car.model === 'tirana-bus' ? 3.5 : 1.5, z: length/2 } },
      distance,
    );
    if (t !== null && t < distance) {
      distance = t;
      objectId = car.id;
    }
  }
  return { distance, objectId };
}

test('walking, chase and aim rays agree with every oriented box as the fleet moves', () => {
  let seed = 27;
  const random = () => (seed = (Math.imul(seed, 1664525)+1013904223) >>> 0) / 2**32;
  const fleet = Array.from({ length: 80 }, (_, i) => ({
    id: 'car-' + i, heading: random()*Math.PI*2,
    x: (random()-.5)*150, z: (random()-.5)*150,
    ...[{model:'tirana-bus'}, {model:'bike'}, {w:3.2, d:26}, {model:'saloon'}][i%4],
  }));
  let hits = 0;
  for (let i = 0; i < 360; ++i) {
    const car = fleet[i%fleet.length];
    const a = { x: (random()-.5)*65, y: .2+random()*3, z: (random()-.5)*65 };
    a.y += groundHeight(a.x, a.z);
    const d = { x: Math.sin(i), y: (random()-.5)*.08, z: Math.cos(i) };
    const max = [1.1, 6.5, 10, 15, 60, 250][i%6];
    if (i%2 === 0) {
      car.x = a.x + d.x*max*.6;
      car.z = a.z + d.z*max*.6;
      car.heading += .72;
    }
    const ignore = i%5 ? '' : car.id;
    const hit = world.cast(a, d, max, fleet, ignore);
    if (hit.kind === 'car') hits++;
    assert.deepEqual({ distance:hit.distance, objectId:hit.objectId },
      exhaustive(a, d, max, fleet, ignore), 'ray ' + i);
  }
  assert.ok(hits > 50 && hits < 340);
});

test('bus overhang, equal contacts and moved vehicles are checked at their live pose', () => {
  const a = { x:0, y:groundHeight(0,0)+1, z:0 }, d = { x:0, y:0, z:1 };
  const bus = { id:'bus', x:8.999, z:2, heading:Math.PI/2, model:'tirana-bus' };
  const other = { ...bus, id:'second' };
  const fleet = [bus, other];
  assert.equal(world.cast(a, d, 1.1, fleet).objectId, 'bus');
  assert.equal(world.cast(a, d, 1.1, fleet, 'bus').objectId, 'second');
  bus.x = other.x = 1200;
  assert.notEqual(world.cast(a, d, 1.1, fleet).kind, 'car');
  bus.x = bus.z = 0;
  assert.equal(world.cast(a, {x:0,y:1,z:0}, 1, fleet).distance, 0);
});

test('a distant vehicle needs no orientation calculation and idle props request no fleet', () => {
  const far = {id:'far', model:'tirana-bus', x:900, z:0, get heading(){assert.fail('distant box');}};
  world.cast({x:0,y:2,z:0}, {x:-1,y:0,z:0}, 10, [far]);
  const props = new ThrowableSimulation({ cars(){assert.fail('unused fleet');} });
  props.step(1/60);
});

test('street solids keep walk and cast queries in sync across cell seams and moves', () => {
  const box = (id, x, z) => ({
    id, baseY:0, h:2, p:[[x-1,z-1],[x+1,z-1],[x+1,z+1],[x-1,z+1]]
  });
  const extent = 32768 * 40;
  const scene = new StreetWorld([
    box('cart', -40, 40), box('east', extent+10, 5), box('west', -extent+10, 5)
  ], false);
  const [cart, east, west] = scene.solids;
  for (const x of [-40.01, -40]) for (const z of [39.99, 40]) {
    assert.deepEqual(scene.nearby(x, z), [cart]);
  }
  assert.deepEqual(scene.nearby(extent+10, 5), [east]);
  assert.deepEqual(scene.nearby(-extent+10, 5), [west]);
  const cast = () => scene.cast({x:-103,y:1,z:40}, {x:1,y:0,z:0}, 90);
  assert.equal(cast().objectId, 'cart');
  scene.removeFromCells(cart);
  assert.deepEqual(scene.nearby(-40,40), []);
  assert.notEqual(cast().objectId, 'cart');
  scene.addToCells(cart);
  assert.equal(cast().objectId, 'cart');
});
