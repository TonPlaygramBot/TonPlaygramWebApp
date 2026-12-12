import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noteColors, popTimes, slingDuration } from '../webapp/src/games/tiranastreets-november/revolucion/neon.mjs';
import { createStarSouvenir } from '../webapp/src/games/tiranastreets-november/revolucion/starSouvenir.ts';
import { createNeonShow } from '../webapp/src/games/tiranastreets-november/revolucion/neonShow.ts';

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

test('one ribbon carries the star and its motion does not change the pickup pose', () => {
  const { group, pendant, update } = createStarSouvenir();
  const stand = group.clone();
  const bands = group.getObjectsByProperty('name', 'Shiriti');
  assert.equal(bands.length, 1);
  const [band] = bands;
  const rest = pendant.position.clone();
  for (const at of popTimes) {
    update(at, false);
    assert.ok(pendant.position.y < rest.y);
    const center = band.position.y + (rest.y - band.position.y) * band.scale.y;
    assert.ok(Math.abs(pendant.position.y - center) < 1e-6);
    assert.equal(band.scale.x, 1);
    assert.equal(band.scale.z, 1);
    assert.deepEqual(stand.getObjectByName('Ylli').position, rest);
    assert.equal(stand.getObjectByName('Shiriti').scale.y, 1);
    update(at, true);
    assert.deepEqual(pendant.position, rest);
    assert.equal(band.scale.y, 1);
  }
});

test('only the current musical star becomes silver, including when a frame skips a beat', () => {
  const { group, update, dispose } = createNeonShow();
  const spheres = group.children.filter(mesh => mesh.geometry.type === 'SphereGeometry');
  assert.equal(spheres.length, 1);
  const [orb] = spheres;
  assert.equal(orb.visible, false);
  const pose = () => [...orb.position, ...orb.scale, ...orb.quaternion];
  for (const linked of [false, true]) {
    for (const tall of [false, true]) {
      const show = (age, still = false) => update(linked ? 1 + age : -1, age, linked, still, tall);
      for (const i of [0, 2, 0, 1, 2]) {
        const start = i ? popTimes[i - 1] : .22;
        show(start);
        assert.equal(orb.visible, true);
        assert.equal(orb.material.uniforms.note.value.getHex(), noteColors[i]);
        assert.equal(Math.sign(orb.position.x), i - 1);
        assert.ok(orb.scale.x > 0);
        const initial = pose();
        show(start);
        assert.deepEqual(pose(), initial);
        show(start, true);
        const still = pose();
        show(popTimes[i] - .001, true);
        assert.equal(orb.material.uniforms.pulse.value, 0);
        assert.deepEqual(pose(), still);
      }
      show(popTimes.at(-1));
      assert.equal(orb.visible, false);
      show(.22);
      show(slingDuration);
      assert.equal(orb.visible, false);
    }
  }
  update(-1, .22, false, false, false);
  update(.9, -1, false, false, false);
  assert.equal(orb.visible, false);
  assert.equal(group.visible, true);
  update(-1, -1, false, false, false);
  assert.equal(group.visible, false);
  const freed = new Set();
  for (const resource of [orb.geometry, orb.material]) {
    resource.addEventListener('dispose', () => freed.add(resource));
  }
  dispose();
  assert.equal(freed.size, 2);
  assert.equal(group.children.length, 0);
});
