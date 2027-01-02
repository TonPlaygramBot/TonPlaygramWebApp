import assert from 'node:assert/strict';
import test from 'node:test';
import {StreetWorld} from './spatialCore.mjs';

const rectangle = (left, back, right, front) =>
  [[left, back], [right, back], [right, front], [left, front]];

test('a tangent supports feet and permits sliding, including at a cell boundary', () => {
  const world = new StreetWorld([{h:3, p:rectangle(0, 0, 8, 8)}], false);
  const floor = new StreetWorld([], false).surface(-.34, 1);
  for (const [x,z] of [[-.34, 1], [2, -.34], [-.34, 0]]) {
    assert.equal(world.surface(x, z, 3), 3);
    assert.equal(world.surface(x, z, 2.999), floor);
    assert.ok(world.clearance({x, z, y:0}, 1.78));
  }
  assert.equal(world.surface(-.34001, 1), floor);
  assert.equal(world.surface(-.25, -.25), floor, 'outside the rounded corner');
  assert.equal(world.surface(-.24, -.24), 3);
  assert.equal(world.clearance({x:-.33999, z:1, y:0}, 1.78), false);
  assert.equal(world.clearance({x:-.24, z:-.24, y:0}, 1.78), false);
});

test('carved doorways, courtyard edges and stacked landings retain their heights', () => {
  const lower = {h:2, p:rectangle(0,0,10,10)};
  const upper = {h:5, minY:3, p:rectangle(0,0,10,10),
    holes:[rectangle(-1,1,3,3),rectangle(4,4,8,8)]};
  const world = new StreetWorld([lower, upper, {h:7, minY:6, fixture:true, p:upper.p}], false);
  assert.equal(world.surface(.01, 2), 2, 'no support at the cut-out outer wall');
  assert.equal(world.surface(2.7, 2), 5);
  assert.equal(world.surface(4.3, 6), 5);
  assert.equal(world.surface(6, 6), 2);
  assert.equal(world.surface(9, 6, 4.99), 2);
  assert.equal(world.surface(9, 6, 5), 5);
  assert.ok(world.clearance({x:.01,z:2,y:3},1.78));
  assert.equal(world.clearance({x:.01,z:2,y:6},1.78),false, "overhead fixture still blocks the capsule");
  assert.equal(world.clearance({x:4.3,z:6,y:3},1.78),false);
  assert.ok(world.clearance({x:6,z:6,y:3},1.78));
});

test('surface bypasses distant footprints in the same cell and lower covered faces', () => {
  const world = new StreetWorld([
    {h:3,p:rectangle(1,1,3,3)},
    {h:7,p:rectangle(20,20,30,30)},
    {h:2,p:rectangle(1,1,3,3)}
  ],false);
  assert.equal(world.nearby(2,2).length,3);
  for (const b of world.solids.slice(1)) {
    Object.defineProperty(b,'p',{get(){throw Error('unexpected polygon scan')}});
  }
  assert.equal(world.surface(2,2),3);
});
