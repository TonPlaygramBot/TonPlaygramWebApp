import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadDetails } from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import { NODE_ZEBRAS } from '../webapp/src/games/tirana-street-detail/nodeZebraData.mjs';

test('point lookup on a negative cell boundary counts each road reference once', () => {
  const roads = [-1, 1].flatMap(side => [
    { way: 1, nodeA: 5, a: [-32, 0], b: [-32 + 12 * side, 0], w: 6.2, surface: 'asphalt' },
    { way: 2, nodeA: 5, a: [-32, 0], b: [-32, 6 * side], w: 2.4,
      walk: true, tags: { footway: 'crossing', crossing: 'zebra' } }
  ]);
  const paint = rows => buildRoadDetails({ roads: rows }).decals.filter(p => p.kind === 'way-zebra');
  const expected = paint(roads);
  assert.equal(expected.length, 6);
  assert.deepEqual(expected.map(p => p.z < 0), [true, true, true, false, false, false]);
  assert.deepEqual(paint([...roads, roads[0], roads[1]]), expected);
  // A different source row at the same coordinates makes the junction ambiguous.
  assert.deepEqual(paint([...roads, { ...roads[0] }]), []);
});

test('padded crossing lookup keeps the original order across multiple grid cells', () => {
  const [nodeA, x, z, name] = NODE_ZEBRAS.find(row => row[0] === '1458030848');
  const roads = [-1, 1].map(side => ({ nodeA, name, a: [x, z], b: [x + 40 * side, z], w: 8 }));
  const paint = rows => buildRoadDetails({ origin: [41.3275, 19.8188], roads: rows },
    { includePosts: false }).decals.filter(p => p.kind === 'node-zebra');
  const expected = paint(roads);
  assert.equal(expected.length, 8);
  assert.ok(expected[0].z > z && expected.at(-1).z < z);
  assert.deepEqual(paint([...roads, roads[1]]), expected);
  assert.deepEqual(paint([...roads, { ...roads[1] }]), []);
});
