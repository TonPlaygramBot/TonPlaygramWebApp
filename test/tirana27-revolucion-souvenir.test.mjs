import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Quaternion, Vector3 } from '../webapp/node_modules/three/build/three.module.js';
import { noteColors, popTimes, slingDuration } from '../webapp/src/games/tiranastreets-november/revolucion/neon.mjs';
import { createStarSouvenir } from '../webapp/src/games/tiranastreets-november/revolucion/starSouvenir.ts';
import { createSilverChimes } from '../webapp/src/games/tiranastreets-november/revolucion/silverChimes.ts';

test('Turi’s souvenir lights up on the three notes and stays steady with reduced motion', () => {
  const { group, update } = createStarSouvenir();
  const jewel = group.children.find(mesh => mesh.material.emissive.getHex() !== 0);
  const rest = jewel.material.emissiveIntensity;
  for (const at of popTimes) {
    update(at, false);
    assert.ok(jewel.material.emissiveIntensity > rest);
    update(at, true);
    assert.equal(jewel.material.emissiveIntensity, rest);
  }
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

test('the ribbon follows both palms and keeps all three silver notes attached', () => {
  const { group, update } = createSilverChimes();
  assert.equal(group.visible, false);
  const wood = new Group();
  const right = new Vector3(), turn = new Quaternion();
  const notes = popTimes.map((_,i) => group.getObjectByName('Note ' + (i+1)));
  const ribbon = group.children.find(c => c.geometry?.type === 'PlaneGeometry').geometry;
  const vertices = ribbon.attributes.position;
  const width = ribbon.parameters.widthSegments;
  const length = ribbon.parameters.heightSegments;
  function center(row) {
    const i = row * (width + 1);
    return new Vector3().fromBufferAttribute(vertices,i)
      .lerp(new Vector3().fromBufferAttribute(vertices,i + width), .5);
  }
  for (let i = 0; i < 115; i++) {
    const time = i/60;
    wood.position.set(.24, 1.32, .35);
    wood.rotation.set(.09, .14, time * .3);
    right.set(-.17 + .08 * Math.cos(4*time), 1.3 + .05*Math.sin(9*time), .41);
    turn.setFromAxisAngle(new Vector3(1,0,0), .21*Math.cos(5*time));
    update(wood, right, turn, time, 1, false);
    assert.equal(ribbon.attributes.position, vertices);
    assert.ok(center(0).distanceTo(wood.localToWorld(new Vector3(-.012,.076,0))) < 1e-6);
    assert.ok(center(length).distanceTo(new Vector3(0,.075,0).applyQuaternion(turn).add(right)) < 1e-6);
    for (const bead of notes) {
      let separation = Infinity;
      for (let row = 0; row <= length; row++) separation = Math.min(separation, center(row).distanceTo(bead.position));
      assert.ok(separation < bead.scale.x);
    }
  }
  update(wood, right, turn, slingDuration, 0, false);
  assert.equal(group.visible, false);
});

test('one silver bead responds per note, and reduced motion keeps the display still', () => {
  const { group, update } = createSilverChimes();
  const wood = new Group(), right = new Vector3(-.23,0,0), turn = new Quaternion();
  const notes = popTimes.map((_,i) => group.getObjectByName('Note ' + (i+1)));
  const pulses = () => notes.map(b => b.material.uniforms.pulse.value);
  assert.deepEqual(notes.map(b => b.material.uniforms.note.value.getHex()), noteColors);
  const shape = () => notes.map(b => [...b.position, ...b.scale, ...b.quaternion]);
  let still;
  for (const [i,time] of popTimes.entries()) {
    update(wood, right, turn, time, 1, false);
    assert.deepEqual(pulses(), popTimes.map((_,j) => Number(i === j)));
    const before = shape();
    update(wood, right, turn, time, 1, false);
    assert.deepEqual(shape(), before);
    update(wood, right, turn, time, 1, true);
    assert.deepEqual(pulses(), [0,0,0]);
    still ??= shape();
    assert.deepEqual(shape(), still);
  }
});
