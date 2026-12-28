import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openExits, setTrafficDiversions, trafficDiversions } from './trafficDiversions.mjs';

test('a bus diverts one turn earlier than a car when only a narrow street bypasses the closure', () => {
  const nodes = [[0,120],[0,95],[0,60],[0,-100],[50,95],[50,60]];
  const links = nodes.map(() => []);
  function road(from, to, busLane = true) {
    const a = nodes[from], b = nodes[to];
    const edge = { from, to, w: busLane ? 8 : 4, len: Math.hypot(b[0]-a[0],b[1]-a[1]), lane: 0, busLane };
    links[from].push(edge);
    return edge;
  }
  road(0, 1);
  const approach = road(1, 2), detour = road(1, 4);
  const closed = road(2, 3), narrow = road(2, 5, false);
  const point = (edge, t = 1) => {
    const a = nodes[edge.from], b = nodes[edge.to];
    return { x: a[0]+(b[0]-a[0])*t, z: a[1]+(b[1]-a[1])*t };
  };
  const state = { mode:'solo', npcs:[] }, graph = { nodes, links };
  setTrafficDiversions(state, [{ district:1, x:0, z:0, s:0, c:1, length:70 }]);
  const plan = trafficDiversions(state, graph, point, () => true);
  assert.ok(plan.blocked.has(closed));
  assert.ok(plan.busAvoid.has(approach) && !plan.avoid.has(approach));
  assert.deepEqual(openExits(plan, links[1], 0, true), [detour]);
  assert.deepEqual(openExits(plan, links[1], 0, false), [approach, detour]);
  assert.deepEqual(openExits(plan, links[2], 1, false), [narrow]);
  assert.equal(trafficDiversions({ npcs:[] }, graph, point, () => true), undefined);
  setTrafficDiversions(state, []);
  assert.equal(trafficDiversions(state), undefined);
  assert.deepEqual(links[1], [approach, detour]);
});
