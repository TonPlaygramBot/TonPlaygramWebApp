import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mottaGardenModels } from '../webapp/src/games/tirana-street-life/mottaGarden.mjs';

const world = { origin: [41.3275, 19.8188], buildings: [{ id: 1227869701 }], roads: [] };

test('Motta awning checks all four actual rendered pole positions', () => {
  const calls = [];
  const models = mottaGardenModels(world, { clear: (point, radius) => {
    if (radius === .19) calls.push(point);
    return true;
  }});
  const awning = models.find(x => x.id.startsWith('motta-garden-awning/'));
  assert.ok(awning);
  const poles = awning.parts.filter(p => p.shape === 'cylinder')
    .map(p => ({ x: awning.x + p.p[0], z: awning.z + p.p[2] }));
  assert.equal(poles.length, 4);
  assert.deepEqual(calls, poles);
  assert.equal(models.length, 5);
});

test('blocked rear pole omits the canopy but preserves all four clear seating bays', () => {
  const models = mottaGardenModels(world, { clear: () => true });
  const awning = models.find(x => x.id.startsWith('motta-garden-awning/'));
  const [, , rearPoleZ] = awning.parts.find(p => p.shape === 'cylinder').p;
  const result = mottaGardenModels(world, { clear: () => true,
    blocked: (_x, z, radius) => radius < .2 && Math.abs(awning.z + rearPoleZ - z) < .001,
  });
  assert.deepEqual(result.map(x => x.id), models.filter(x => x !== awning).map(x => x.id));
});
