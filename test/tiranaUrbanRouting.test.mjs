import test from 'node:test';
import assert from 'node:assert/strict';
import {urbanTrafficGraph} from '../webapp/src/games/tirana-neighbourhood/urbanRoutingCore.mjs';

test('traffic keeps legal round trips while preserving edge order, orientation and duplicates', () => {
  // 0 → 2 → 4 → 0. A car can arrive at 1 but cannot return, and it can
  // leave 3 but cannot get there. Node 5 belongs to a disconnected loop.
  const graph = {
    nodes: Array.from({length: 6}, (_, i) => [i, i]),
    edges: [[0, 1], [2, 0], [0, 3], [2, 4], [4, 0], [2, 4], [5, 5]],
    directions: [1, -1, -1, 1, 1, 1, 0]
  };
  const result = urbanTrafficGraph(graph);
  assert.deepEqual(result, {
    nodes: [[0, 0], [2, 2], [4, 4]],
    edges: [[1, 0], [1, 2], [2, 0], [1, 2]],
    directions: [-1, 1, 1, 1]
  });
  assert.equal(result.nodes[1], graph.nodes[2]);
  result.edges[0][0] = 99;
  assert.deepEqual(graph.edges[1], [2, 0]);
  assert.equal(graph.directions[1], -1);
});

test('empty and isolated graphs remain valid and missing directions mean two-way', () => {
  assert.deepEqual(urbanTrafficGraph({nodes: [], edges: []}), {nodes: [], edges: [], directions: []});
  const nodes = [[1, 1], [2, 2], [3, 3]];
  assert.deepEqual(urbanTrafficGraph({nodes, edges: [[1, 2]]}),
    {nodes: [nodes[0]], edges: [], directions: []});
  const edges = [[1, 0], [1, 2], [2, 2]];
  assert.deepEqual(urbanTrafficGraph({nodes, edges}), {nodes, edges, directions: [0, 0, 0]});
  assert.deepEqual(urbanTrafficGraph({nodes, edges, directions: [0]}), {nodes, edges, directions: [0, 0, 0]});
});

test('round-trip filtering agrees with transitive closure for all 64 directed triangles', () => {
  const nodes = [[0, 0], [1, 0], [1, 1]];
  for (let mask = 0; mask < 64; mask++) {
    const linked = nodes.map((_, i) => nodes.map((_, j) => i === j));
    const edges = [], directions = [];
    for (let i = 0; i < nodes.length; i++) {
      const j = (i + 1) % 3;
      const pair = mask >> (2 * i) & 3;
      if (!pair) continue;
      linked[i][j] = !!(pair & 1);
      linked[j][i] = !!(pair & 2);
      edges.push([i, j]);
      directions.push(pair === 3 ? 0 : pair === 1 ? 1 : -1);
    }
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) linked[i][j] ||= linked[i][k] && linked[k][j];
      }
    }
    const result = urbanTrafficGraph({nodes, edges, directions});
    const retained = nodes.filter((_, i) => linked[0][i] && linked[i][0]);
    assert.deepEqual(result.nodes, retained, 'triangle ' + mask);
    assert.deepEqual(urbanTrafficGraph(result), result, 'idempotence ' + mask);
  }
});
