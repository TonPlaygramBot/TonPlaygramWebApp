import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignCareerRoadBody, CAREER_VANS, COLLECTION_BY_ID, collectionVehicleFor, roadTemplateFor, roadVehicleFor
} from '../webapp/src/games/tiranastreets-november/shared/vehicleCollection.mjs';
import {driverSocket, driverWheel} from '../webapp/src/games/tiranastreets-november/shared/driverView.mjs';
import {cabinAssetId} from '../webapp/src/games/tiranastreets-november/shared/vehicleCabins.mjs';
import {drivingScale} from '../webapp/src/games/tiranastreets-november/shared/drivingScale.mjs';
import {cityVehicleVoice} from '../webapp/src/games/tiranastreets-november/cityVehicleAudio.mjs';

const bodies = new Map([
  ['sedan', 'benz'], ['taxi', 'benz'], ['city-car', 'ford'],
  ['city-ev', 'jaguar'], ['sedan-sports', 'audi']
]);
const expected = new Set(bodies.values());
const sedanFleet = new Set([...expected, 'cargo-van', 'passenger-van']);
const variants = model => model==='taxi' ? expected : sedanFleet;
const seeds = [1, 2, 37, 2026, 17331, 65535, 12345678, 0x7fffffff];
function chosen(id, model, seed) {
  const car = {id, model, speed:12, npcDriver:true};
  assignCareerRoadBody(car, seed);
  assert.equal(car.model, model, 'retain simulation role');
  assert.equal(car.id, id);
  assert.equal(car.npcDriver, true);
  assert.equal(collectionVehicleFor(car), undefined, 'ordinary traffic must not consume collection slots');
  return car;
}

test('ordinary traffic stays varied and stable across traversal order, with a different mix per seed', () => {
  for (const model of ['sedan', 'taxi']) {
    const mixes = new Set();
    for (const seed of seeds) {
      const ids = Array.from({length:512}, (_,i) => 'traffic-'+i);
      const pick = id => roadVehicleFor(chosen(id, model, seed)).id;
      const fleet = ids.map(pick);
      assert.deepEqual(ids.reverse().map(pick).reverse(), fleet);
      assert.deepEqual(new Set(fleet), variants(model));
      assert.ok(fleet.filter(asset => asset === 'benz').length < fleet.length * .30,
        `${model} seed ${seed} has too many Benz cars`);
      mixes.add(fleet.join(','));
    }
    assert.equal(mixes.size, seeds.length);
  }
});

test('the four landmark parking spaces always receive four distinct road bodies', () => {
  for (const seed of seeds) {
    const parked = [0,1,2,3].map(i => chosen('parked-'+i, i%2 ? 'taxi' : 'sedan', seed));
    assert.deepEqual(new Set(parked.map(car => roadVehicleFor(car).id)), expected);
  }
});

test('reserved vehicles and other simulation roles are never reassigned', () => {
  for (const special of [
    {collectionVehicle:'golf-gti'}, {collectionVehicle:'benz'}, {forceVehicle:'patrol_sedan'},
    {racingAsset:'bmw'}, {service:'ambulance'}, {bikeType:'city-scooter'},
    {id:'car-local'}, {id:'rival'}, {model:'police'}, {model:'motorbike'},
    {model:'tirana-bus'}, {model:'city-car'}, {model:'sedan-sports'}, {model:'sport'}
  ]) {
    for (const seed of seeds) {
      const car = {id:'traffic-20', model:'sedan', ...special};
      const original = {...car};
      assignCareerRoadBody(car, seed);
      assert.deepEqual(car, original);
    }
  }
});

test('streaming can use a ready template without changing the selected vehicle or its role', () => {
  const ready = new Map([['city-car', {}]]);
  const ev = {id:'traffic-23', model:'taxi', roadVariant:'city-ev'};
  assert.equal(roadTemplateFor(ev, ready), 'city-car');
  assert.equal(roadVehicleFor(ev).id, 'jaguar');
  ready.set('city-ev', {});
  assert.equal(roadTemplateFor(ev, ready), 'city-ev');
  assert.equal(ev.model, 'taxi');
});

test('road template, collision body, cabin, wheel, driving profile and sound agree', async () => {
  const {vehicleSize} = await import('../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs');
  for (const model of ['sedan','taxi']) {
    const seen = new Set();
    for (let i=0; i<512 && seen.size<variants(model).size; i++) {
      const car = chosen('traffic-'+i, model, 2026);
      const key = roadTemplateFor(car);
      const id = bodies.get(key) ?? key;
      if (seen.has(id)) continue;
      const asset = COLLECTION_BY_ID.get(id) ?? CAREER_VANS.get(id);
      assert.ok(asset, 'unknown road template '+key);
      assert.equal(key, car.roadVariant ?? model);
      assert.equal(roadVehicleFor(car), asset);
      assert.deepEqual(vehicleSize(car), {length:asset.length, width:asset.width});
      const original = CAREER_VANS.has(id) ? {model:id} : {collectionVehicle:id, speed:car.speed};
      if(CAREER_VANS.has(id)){
        assert.equal(drivingScale(car).kind, 'van');
        assert.equal(driverSocket(car).x, -.448);
        assert.equal(COLLECTION_BY_ID.has(id), false);
      }
      assert.equal(cabinAssetId(car), id);
      assert.deepEqual(driverSocket(car), driverSocket(original));
      assert.deepEqual(driverWheel(car), driverWheel(original));
      assert.equal(drivingScale(car), drivingScale(original));
      assert.equal(cityVehicleVoice(car).kind, id==='jaguar' ? 'electric' : 'combustion');
      seen.add(id);
    }
    assert.deepEqual(seen, variants(model));
  }
});
