import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../webapp/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { prepareTuriCueHands } from '../webapp/src/pages/Games/shared/poolRoyalHandDetails.ts';

test('billiard hand highlights soften without changing Turi skinning, UVs or the source model', async () => {
  const bytes = await readFile(new URL('../webapp/public' + TURI_MODEL_URL, import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Decode the shipped geometry and skeleton, skip browser-only images.
  loader.register(() => ({name: 'EXT_texture_webp', loadTexture: async () => new T.Texture()}));
  const {scene} = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  let hands;
  scene.traverse(m => { if (m.material?.name === 'Turi original hands') hands = m; });
  const source = hands.geometry;
  hands.material.userData.humanSurfacePrepared = true;
  prepareTuriCueHands({model: scene});
  const active = hands.geometry;
  assert.notEqual(active, source);
  assert.deepEqual(active.index.array, source.index.array);
  for (const slot of ['position', 'uv', 'skinIndex', 'skinWeight']) {
    assert.deepEqual(active.attributes[slot].array, source.attributes[slot].array);
  }
  const before = source.attributes.normal, after = active.attributes.normal;
  assert.ok(after.normalized && after.array instanceof Int16Array);
  const a = new T.Vector3(), b = new T.Vector3();
  let softened = 0;
  for (let i = 0; i < before.count; i++) {
    a.fromBufferAttribute(before, i).normalize();
    b.fromBufferAttribute(after, i);
    assert.ok(Math.abs(b.length() - 1) < .0001);
    assert.ok(a.angleTo(b) < .16, 'only a small change to the authored normal');
    if (a.distanceTo(b) > .001) softened++;
  }
  assert.ok(softened > 0);
  prepareTuriCueHands({model: scene});
  assert.equal(hands.geometry, active);
});
