import assert from 'node:assert/strict';
import { test } from 'node:test';
import { burstTime, previewTime, slingDuration } from '../webapp/src/games/tiranastreets-november/revolucion/neon.mjs';
import { paintBubble } from '../webapp/src/games/tiranastreets-november/revolucion/paintMural.ts';
import { createStarSouvenir } from '../webapp/src/games/tiranastreets-november/revolucion/starSouvenir.ts';
import { createNeonShow } from '../webapp/src/games/tiranastreets-november/revolucion/neonShow.ts';

test('paint slides straight to its mark inside the print and flattens on contact', () => {
  for (const x of [-.82, 0, .82]) for (const y of [-.34, 0, .34]) {
    const start = paintBubble(x, y, previewTime, false);
    let distance = Infinity;
    for (let i = 0; i <= 16; i++) {
      const b = paintBubble(x, y, previewTime + i * .01, false);
      assert.ok(Math.abs(b.x) + b.size < 1 && Math.abs(b.y) + b.size < .5);
      assert.ok(Math.abs((b.x - x) * (start.y - y) - (b.y - y) * (start.x - x)) < 1e-8);
      const next = Math.hypot(b.x - x, b.y - y);
      assert.ok(next <= distance);
      distance = next;
    }
    assert.equal(distance, 0);
    assert.equal(start.compress, 0);
    assert.equal(paintBubble(x, y, burstTime, false).compress, 1);
    assert.deepEqual(paintBubble(x, y, previewTime, true), paintBubble(x, y, burstTime, true));
  }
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

test('one ribbon carries the star and its motion does not change the pickup pose', () => {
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
  assert.deepEqual(stand.getObjectByName('Ylli').position, rest);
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
