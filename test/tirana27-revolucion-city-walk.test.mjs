import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD } from '../webapp/src/games/tiranastreets-november/shared/centralWorld.mjs';
import { bounds, distance, inside, spatialIndex } from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import { wallSegmentDistance } from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';
import { routeFor } from '../webapp/src/games/tiranastreets-november/revolucion/route.mjs';
import {
  districts, paths, toWorld, toLocal, walkCity, directionsTo, leavesLane, gatheringAt
} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';

const metres = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pair = p => [p.x, p.z];
const contains = p => paths.some(({ a, b, width }) => distance(pair(p), pair(a), pair(b)) <= width / 2 + 1e-6);

test('districts keep the original square and follow the named street surfaces', () => {
  const boulevard = 'Bulevardi Dëshmorët e Kombit';
  const streets = [null, boulevard, boulevard, 'Rruga Çamëria', 'Rruga Xhorxh W. Bush', boulevard, 'Rruga e Durrësit'];
  assert.equal(districts.length, streets.length);
  const square = WORLD.areas.find(poly => inside(0, 0, poly));
  for (const [i, d] of districts.entries()) {
    if (!i) {
      for (const [key, value] of Object.entries(routeFor(0))) assert.equal(d[key], value);
      assert.ok(inside(d.x, d.z, square));
    } else {
      const onPlaza = inside(d.x, d.z, square);
      assert.ok(WORLD.roads.some(r => r.name === streets[i] &&
        distance(pair(d), r.a, r.b) <= r.w / 2 + (onPlaza ? 2 : 0)), d.name);
    }
    for (const x of [-9, 0, 9]) for (const z of [-75, -36, 0, 6]) {
      const p = { x, z, y: .04 };
      const world = toWorld(i, p);
      const local = toLocal(i, world);
      assert.ok(contains(world), d.name);
      assert.ok(metres(local, p) < 1e-6 && Math.abs(local.y - p.y) < 1e-6);
      assert.ok(metres(walkCity(i, p, p), p) < 1e-6, d.name);
    }
  }
});

test('whole corridors leave room for a player alongside the mapped building walls', () => {
  const nearby = spatialIndex(WORLD.buildings, b => bounds(b.p));
  for (const { a, b, width } of paths) {
    const radius = width / 2 + .45;
    const candidates = nearby((a.x + b.x) / 2, (a.z + b.z) / 2, metres(a, b) / 2 + radius);
    for (const building of candidates) {
      const { p } = building;
      assert.ok(!inside(a.x, a.z, p), building.id);
      for (const [i, corner] of p.entries()) {
        const gap = wallSegmentDistance(pair(a), pair(b), corner, p[(i + 1) % p.length]);
        assert.ok(gap >= radius, building.id + ' · ' + gap);
      }
    }
  }
});

test('the compass guides foot travel between every pair without moving off the path', () => {
  for (const [i, start] of districts.entries()) for (const [j, end] of districts.entries()) {
    let from = { x: 0, z: 0 };
    let hint = directionsTo(i, from, j);
    const budget = Math.ceil(hint.distance) + 1;
    assert.ok(Number.isFinite(budget) && hint.distance + 1e-6 >= metres(start, end));
    for (let step = 0; step < budget && hint.distance > .01; step++) {
      const stride = Math.min(1, hint.distance);
      const moved = walkCity(i, from, {
        x: from.x + Math.sin(hint.yaw) * stride, z: from.z - Math.cos(hint.yaw) * stride
      });
      assert.ok(metres(from, moved) <= stride + 1e-6);
      assert.ok(contains(toWorld(i, moved)));
      from = moved;
      hint = directionsTo(i, from, j);
    }
    assert.ok(metres(toWorld(i, from), end) < .01, start.short + ' to ' + end.short);
  }
});

test('one can slide along a kerb, turn at a junction and walk across the raised bridge', () => {
  const edge = walkCity(1, { x: 8.9, z: -28 }, { x: 12, z: -30 });
  assert.ok(Math.abs(edge.x - 9) < 1e-6 && Math.abs(edge.z + 30) < 1e-6);
  const junction = toWorld(5, { x: 0, z: -75 });
  const branch = paths.find(p => p.a.x === junction.x && p.a.z === junction.z && p.b.x > junction.x + 50);
  const goal = toLocal(5, branch.b);
  assert.ok(metres(walkCity(5, { x: 0, z: -75 }, goal), goal) < 1e-6);
  const bridge = paths.find(p => p.a.y === .18 && p.b.y === .18);
  const middle = { x: (bridge.a.x + bridge.b.x) / 2, z: (bridge.a.z + bridge.b.z) / 2 };
  assert.ok(WORLD.roads.some(r => r.bridge && distance(pair(middle), r.a, r.b) <= r.w / 2));
  const local = toLocal(2, middle);
  assert.ok(Math.abs(toWorld(2, walkCity(2, local, local)).y - .18) < 1e-6);
});

test('side exits require a real junction and the walk stays inside the map at a dead end', () => {
  for (const [i,x,z] of [[0,8.8,-1],[3,-8.8,-5],[4,8.8,-51.1]]) {
    assert.ok(leavesLane(i,{x,z}));
    assert.equal(gatheringAt(i,{x,z}), -1);
    const inside = {x:Math.sign(x)*8, z};
    assert.equal(gatheringAt(i,inside), i);
    assert.equal(gatheringAt(i,inside,true), -1);
    const other = (i+1) % districts.length;
    assert.equal(gatheringAt(other,toLocal(other,toWorld(i,inside)),true), i);
  }
  for (const side of [-1,1]) {
    assert.equal(leavesLane(1,{x:side*8.8,z:-35}), false);
    const wall = walkCity(1,{x:0,z:-35},{x:side*100,z:-35});
    assert.ok(metres(wall,{x:side*9,z:-35}) < 1e-6);
    assert.ok(contains(toWorld(1,wall)));
  }
  const end = walkCity(1,{x:0,z:-72},{x:0,z:-200});
  assert.ok(metres(end,{x:0,z:-84}) < 1e-6);
  assert.ok(contains(toWorld(1,end)));
  assert.equal(gatheringAt(1,end),-1);
});
