import test from 'node:test';
import assert from 'node:assert/strict';
import {transitStarts} from '../webapp/src/games/tiranastreets-november/shared/streetTransit.mjs';

const point = (edge, t) => ({x: edge.x, z: edge.z - edge.len * t});
const marker = (e, ahead, id) => ({id, x: e.x + 4, z: e.z - ahead, yaw: -Math.PI / 2});

test('indexed bus starts match a full scan including tie breaks, occupied berths and reused IDs', () => {
  const edges = Array.from({length: 32}, (_, i) => ({
    x: (i - 16) * 256 - 2, z: i % 2 ? -127 : 1, w: 10, len: 80
  }));
  const stops = edges.flatMap((e, i) => [
    {...marker(e, 52, 'opposite/' + i), yaw: Math.PI / 2},
    marker(e, 61, i === 1 ? 'first/0' : 'first/' + i),
    marker(e, 44, 'second/' + i)
  ]);
  // The iterable offers no length for indexing. Its order and stop identities
  // match the input array, including the duplicate station ID.
  const unindexed = {[Symbol.iterator]: () => stops.values()};
  function run(source, limit) {
    const calls = [];
    const starts = transitStarts(edges, point, source, (p, heading) => {
      calls.push([p, heading]);
      return !(p.x === edges[2].x && p.z < edges[2].z - 48);
    }, limit);
    return {calls, starts};
  }
  for (const limit of [2, 4, Infinity]) {
    const result = run(stops, limit);
    assert.deepEqual(result, run(unindexed, limit));
    assert.equal(result.starts.length, Math.min(edges.length, limit));
    result.starts.forEach((start, i) => {
      assert.equal(start.edge, edges[i]);
      assert.equal(start.stop, stops[3 * i + (i === 1 || i === 2 ? 2 : 1)]);
    });
  }
});

test('long lanes still reach legal markers several cells away', () => {
  const edges = Array.from({length: 20}, (_, i) => ({x: i * 512, z: 0, w: 10, len: 410}));
  const stops = edges.map((e, i) => marker(e, 380, 'long/' + i));
  const starts = transitStarts(edges, point, stops, () => true, Infinity);
  assert.deepEqual(starts.map(s => s.stop), stops);
});
