import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Texture } from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from '../webapp/node_modules/three/examples/jsm/utils/SkeletonUtils.js';
import { fitTuriHandUVs } from '../webapp/src/games/shared/turiHands.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';

test('Turi arm UV borders inset once, leaving face, clothing and triangle winding intact', async () => {
  const file = readFileSync(new URL('../webapp/public' + TURI_MODEL_URL, import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'HEADLESS', loadTexture: async () => new Texture() }));
  const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  const parts = new Map();
  scene.traverse(m => { if (m.isSkinnedMesh) parts.set(m.material.name, m); });
  const mesh = parts.get('model');
  const face = parts.get('Turi multi-view head').geometry.attributes.uv;
  const original = face.array.slice();
  const { uv, skinIndex } = mesh.geometry.attributes;
  const before = uv.clone();
  fitTuriHandUVs(scene);
  const version = uv.version;
  fitTuriHandUVs(clone(scene));
  assert.equal(uv.version, version);
  assert.deepEqual(face.array, original);
  const bones = mesh.skeleton.bones;
  let count = 0;
  for (let i = 0; i < uv.count; i++) {
    const delta = Math.hypot(uv.getX(i) - before.getX(i), uv.getY(i) - before.getY(i)) * 2048;
    if (delta === 0) continue;
    count++;
    assert.ok(delta <= 1.501);
    assert.match(bones[skinIndex.getX(i)].name, /(?:left|right)(?:forearm|hand)/i);
  }
  assert.ok(count > 1500 && count < 2200, String(count));
  const ids = mesh.geometry.index.array;
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i], b = ids[i+1], c = ids[i+2];
    const orientation = u => Math.sign((u.getX(b)-u.getX(a))*(u.getY(c)-u.getY(a)) -
      (u.getX(c)-u.getX(a))*(u.getY(b)-u.getY(a)));
    assert.equal(orientation(uv), orientation(before));
  }
});
