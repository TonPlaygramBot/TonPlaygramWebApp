import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createTrucks, flowSeconds, moveTrucks, nextTruck, supplyWave, waterDye
} from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

function sprays(rate, solo) {
  const trucks = createTrucks(0, 1);
  if (solo) trucks[0].offStreet = true;
  const colors = [];
  let previous;
  for (let i = 0; i < 6; i++) {
    const truck = nextTruck(trucks, previous);
    previous = truck.model;
    const dye = waterDye(truck, true);
    assert.ok(supplyWave(truck, -1, 1 / rate));
    assert.equal(waterDye(truck, true), dye, 'a cancelled warning must not advance the palette');
    for (let tick = 0; tick < flowSeconds * rate; tick++) {
      assert.ok(supplyWave(truck, tick / rate, 1 / rate));
      assert.equal(waterDye(truck), dye);
    }
    assert.equal(supplyWave(truck, flowSeconds, 1 / rate), false);
    colors.push(dye);
    for (const dt of [4, 9, 4]) moveTrucks(trucks, dt);
  }
  return colors;
}

test('water colors rotate per discharge, independent of frame rate and available partners', () => {
  for (const solo of [false, true]) {
    const colors = sprays(30, solo);
    assert.deepEqual(colors, sprays(120, solo));
    assert.equal(new Set(colors.slice(0, 3)).size, 3);
    assert.deepEqual(colors.slice(3), colors.slice(0, 3));
  }
});
