import assert from 'node:assert/strict';
import { test } from 'node:test';
import { popTimes, slingDuration } from '../webapp/src/games/tiranastreets-november/revolucion/neon.mjs';
import { createStarSouvenir } from '../webapp/src/games/tiranastreets-november/revolucion/starSouvenir.ts';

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
