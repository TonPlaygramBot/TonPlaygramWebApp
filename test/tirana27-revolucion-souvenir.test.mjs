import assert from 'node:assert/strict';
import { test } from 'node:test';
import { burstTime, slingDuration } from '../webapp/src/games/tiranastreets-november/revolucion/neon.mjs';
import { createArcadeEffects } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeEffects.ts';
import { createStarSouvenir } from '../webapp/src/games/tiranastreets-november/revolucion/starSouvenir.ts';
import { createNeonShow } from '../webapp/src/games/tiranastreets-november/revolucion/neonShow.ts';

test('the paint splash follows the tagged actor without moving the original contact or floating in mid-air', () => {
  const fx = createArcadeEffects();
  const actor = {x:0,z:-3,duel:{facing:0,fall:0,guard:0}};
  const paint = {x:0,z:-3,facing:0,life:2.35};
  const hit = {x:0,y:1,z:-2.6,age:1,kind:'ink',material:'body',target:0,id:2,dx:0,dz:-1,paint};
  const duel = {actors:[actor],player:{},effects:[hit],shots:[],zones:[],walls:[]};
  const state = {player:{x:0,z:0},duel};
  fx.update(state,false);
  const [mesh] = fx.group.children.filter(m => m.visible);
  const xyz = () => mesh.instanceMatrix.array.slice(12,15);
  const initial = xyz();
  assert.equal(mesh.count,1);
  assert.ok(initial[2] > -3 && initial[2] < -2.6);
  actor.x = 2;
  actor.z = -5;
  actor.duel.facing = Math.PI/2;
  fx.update(state,true);
  const current = xyz();
  assert.ok(Math.abs(current[0] - (2 - (3 + initial[2]))) < 1e-6);
  assert.equal(current[2], -5);
  assert.equal(hit.z,-2.6);
  actor.hidden = true;
  fx.update(state,false);
  assert.equal(mesh.count,0);
  fx.dispose();
});

test('Turi’s souvenir lights up on the paint splash and stays steady with reduced motion', () => {
  const { group, update } = createStarSouvenir();
  const jewel = group.children.find(mesh => mesh.material.emissive.getHex() !== 0);
  const rest = jewel.material.emissiveIntensity;
  update(burstTime, false);
  assert.ok(jewel.material.emissiveIntensity > rest);
  update(burstTime, true);
  assert.equal(jewel.material.emissiveIntensity, rest);
  update(slingDuration, false);
  assert.equal(jewel.material.emissiveIntensity, rest);
});

test('the pickup can be displayed separately while sharing the batched mesh data', () => {
  const { group } = createStarSouvenir();
  const stand = group.clone();
  stand.scale.setScalar(3);
  assert.equal(group.scale.x, 1);
  assert.ok(group.children.length > 0 && group.children.length <= 4);
  for (const [i, mesh] of group.children.entries()) {
    assert.equal(stand.children[i].geometry, mesh.geometry);
    assert.equal(stand.children[i].material, mesh.material);
    for (const attribute of Object.values(mesh.geometry.attributes)) {
      assert.ok(attribute.array.every(Number.isFinite));
    }
  }
});

test('one ribbon carries the crest and its motion does not change the pickup pose', () => {
  const { group, pendant, update } = createStarSouvenir();
  const stand = group.clone();
  const bands = group.getObjectsByProperty('name', 'Shiriti');
  assert.equal(bands.length, 1);
  const [band] = bands;
  const rest = pendant.position.clone();
  update(burstTime, false);
  assert.ok(pendant.position.y < rest.y);
  const center = band.position.y + (rest.y - band.position.y) * band.scale.y;
  assert.ok(Math.abs(pendant.position.y - center) < 1e-6);
  assert.equal(band.scale.x, 1);
  assert.equal(band.scale.z, 1);
  assert.deepEqual(stand.getObjectByName('Stema').position, rest);
  assert.equal(stand.getObjectByName('Shiriti').scale.y, 1);
  update(burstTime, true);
  assert.deepEqual(pendant.position, rest);
  assert.equal(band.scale.y, 1);
});

test('stage lights keep their own buffers and no longer draw the paint sphere or confetti', () => {
  const { group, update, dispose } = createNeonShow();
  const [lights] = group.children;
  assert.equal(group.children.length, 1);
  const { index, attributes } = lights.geometry;
  for (const tall of [true, false]) {
    for (const still of [true, false]) {
      update(.8, still, tall);
      assert.equal(group.visible, true);
      const { count } = lights.geometry.drawRange;
      assert.ok(count > 0 && count <= index.count);
      assert.ok(index.array.slice(0, count).every(i => i < attributes.position.count));
    }
  }
  update(-1, false, false);
  assert.equal(group.visible, false);
  const freed = new Set();
  for (const resource of [lights.geometry, lights.material]) {
    resource.addEventListener('dispose', () => freed.add(resource));
  }
  dispose();
  assert.equal(freed.size, 2);
  assert.equal(group.children.length, 0);
});
