import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrafficRoadGraph, roadPointKey} from './trafficRoadGraph.mjs';

test('road point keys preserve centimetre aliases, ties and signed zero across both packing boundaries', () => {
  const coordinates = [
    -10485.77, -10485.764, -10485.76, -10485.75, -1.005, -1, -.005, -.004, -.001,
    -0, 0, .001, .005, .01, 1, 1.005, 1.01, 2.675, 2.67, 2.68,
    10485.75, 10485.759, 10485.76, 10485.77, 20971.52
  ];
  const oldToNew = new Map(), newToOld = new Map();
  for (const x of coordinates) for (const z of coordinates) {
    const old = `${x.toFixed(2)},${z.toFixed(2)}`, key = roadPointKey(x, z);
    // As with Map keys, +0 and -0 are aliases. Strings such as "-0.00" remain distinct.
    if (oldToNew.has(old)) assert.ok(oldToNew.get(old) === key);
    if (newToOld.has(key)) assert.equal(newToOld.get(key), old);
    oldToNew.set(old, key);
    newToOld.set(key, old);
  }
});

test('traffic keeps source order, lane widths, incoming degree and one-way bus routes', () => {
  const nodes = [[0,0], [40,0], [40,-20], [0,-20], [0,-19.996]];
  const result = buildTrafficRoadGraph({
    graph: {
      nodes, edges: [[0,1], [1,2], [2,4], [4,3], [0,4]],
      directions: [0, 1, -1, 0, 0]
    },
    roads: [
      {a: nodes[1], b: [.002,0], w: 7},
      {a: nodes[0], b: nodes[1], w: 6},
      {a: nodes[1], b: nodes[2], w: 6.3, highway: 'primary'},
      {a: nodes[2], b: nodes[3], w: 6.3, highway: 'secondary', bridge: true},
      {a: nodes[4], b: nodes[0], w: 7, walk: true}
    ]
  });
  assert.equal(result.at.get(roadPointKey(...nodes[3])), 4);
  assert.deepEqual([...result.degree], [2,2,2,0,2]);
  assert.deepEqual(result.links.map(row => row.map(edge => edge.to)), [[1,4],[0,2],[],[],[2,0]]);
  assert.deepEqual(result.edges.map(({from,to,w,lane,busLane}) => [from,to,w,lane,busLane]), [
    [0,1,6,1.44,false], [1,0,6,1.44,false],
    [1,2,6.3,0,true], [4,2,6.3,0,false],
    [0,4,5.5,5.5*.24,false], [4,0,5.5,5.5*.24,false]
  ]);
});
