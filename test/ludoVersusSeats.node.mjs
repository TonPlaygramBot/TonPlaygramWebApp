import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Group, Vector3 } from '../webapp/node_modules/three/build/three.module.js';
import { ludoChairBearing, ludoLocalChairInset } from '../webapp/src/utils/ludoSeatLayout.js';

test('head-to-head chair/actor groups occupy opposite sides and face the board', () => {
  const local = new Group();
  const rival = new Group();
  for (const [index, chair, radius] of [[0, local, .88], [1, rival, 1.04]]) {
    const seatAngle = ludoChairBearing(index, 2);
    chair.position.set(Math.cos(seatAngle) * radius, .25, Math.sin(seatAngle) * radius);
    chair.lookAt(0, .25, 0);
  }
  assert.ok(local.position.z > 0 && rival.position.z < 0);
  assert.ok(Math.abs(local.position.x) < 1e-12 && Math.abs(rival.position.x) < 1e-12);
  assert.ok(local.getWorldDirection(new Vector3()).dot(rival.getWorldDirection(new Vector3())) < -.99999);
});

test('one, three and four players retain the authored slots, including the local bottom chair', () => {
  const stock = [Math.PI / 2, 0, Math.PI * 1.5, Math.PI];
  for (const count of [1, 3, 4]) {
    assert.deepEqual(Array.from({length:count}, (_, index) => ludoChairBearing(index, count)), stock.slice(0,count));
  }
  assert.equal(ludoChairBearing(0, 2), stock[0]);
});

test('production chair, avatar, actor and die anchors use logical roster order with the visual bearing', () => {
  const route = readFileSync(new URL('../webapp/src/pages/Games/LudoBattleRoyal.jsx', import.meta.url), 'utf8');
  assert.match(route, /const angle = ludoChairBearing\(i, activePlayerCount\);/);
  assert.match(route, /const chair = chairs\[playerIndex\];\s*const humanTemplate = humanTemplates\[playerIndex\];/);
  assert.match(route, /group\.add\(avatarAnchor\);[\s\S]{0,140}?chairs\.push\(\{ group, anchor: avatarAnchor,/);
  assert.match(route, /const bearing = ludoChairBearing\(playerIndex, activePlayerCount\);/);
  assert.match(route, /const chairGroup = chairList\?\.\[i\]\?\.group;/);
});

test('only local chair and its attached actor move; the old rail anchor stays fixed', () => {
  for (const count of [1, 2, 3, 4]) {
    for (let i = 0; i < count; i++) {
      const seatDir = new Vector3(Math.cos(ludoChairBearing(i, count)), 0, Math.sin(ludoChairBearing(i, count)));
      const radius = i === 0 ? 1.04 : 1.076;
      const inset = ludoLocalChairInset(i, radius, .7, .2);
      const chair = new Group(), actor = new Group();
      chair.position.copy(seatDir).multiplyScalar(radius - inset);
      chair.lookAt(0, 0, 0);
      chair.add(actor);
      assert.equal(inset, i === 0 ? .07 : 0);
      assert.ok(Math.abs(actor.getWorldPosition(new Vector3()).length() - (radius - inset)) < 1e-12);
      assert.ok(chair.localToWorld(new Vector3(0, 0, -inset)).distanceTo(seatDir.multiplyScalar(radius)) < 1e-12);
    }
  }
});

test('local seat inset caps movement for a wider chair/table and never pushes other seats', () => {
  assert.ok(Math.abs(ludoLocalChairInset(0, 1.04, .8, .2) - .025) < 1e-12);
  assert.equal(ludoLocalChairInset(0, 1.04, .84, .2), 0);
  assert.equal(ludoLocalChairInset(0, 1.04, undefined, .2), 0);
  assert.equal(ludoLocalChairInset(1, 1.04, .7, .2), 0);
});

test('changing either furniture theme rechecks the local clearance', () => {
  const route = readFileSync(new URL('../webapp/src/pages/Games/LudoBattleRoyal.jsx', import.meta.url), 'utf8');
  assert.match(route, /refitLudoLocalChair\(arena\.chairs\?\.\[0\], tableInfo, arena\.chairTemplate\)/);
  assert.match(route, /refitLudoLocalChair\(arena\.chairs\?\.\[0\], arena\.tableInfo, chairBuild\.chairTemplate\)/);
});
