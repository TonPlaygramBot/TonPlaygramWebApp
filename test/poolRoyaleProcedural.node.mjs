import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { createShowoodTemplate } from '../webapp/src/pages/Games/poolRoyaleShowoodTable.js';
import { fillPoolCloth } from '../webapp/src/pages/Games/poolRoyaleWeave.js';
import { refinePoolCloth } from '../webapp/src/pages/Games/poolRoyaleClothDetail.js';
import { encodeGeometry } from '../webapp/scripts/cueTableProfile.mjs';
import { decodeGeometry } from '../webapp/src/pages/Games/shared/cueTableProfile.js';
import { POOL_ROYALE_SHOWOOD_PROFILE } from '../webapp/src/config/poolRoyaleShowoodProfile.js';

test('Showood regenerates every original surface with the reviewed index order, UVs and normals', () => {
  const root = createShowoodTemplate();
  const hash = createHash('sha256');
  let surfaces = 0;
  let vertices = 0;
  let indices = 0;
  root.traverse(child => {
    if (!child.isMesh) return;
    const { attributes, index } = child.geometry;
    surfaces++;
    vertices += attributes.position.count;
    indices += index.count;
    for (const attribute of [attributes.position, attributes.uv, attributes.normal, index]) hash.update(attribute.array);
  });
  assert.deepEqual({ surfaces, vertices, indices }, { surfaces: 14, vertices: 79946, indices: 145668 });
  // Independent byte digest of these accessors in node/primitive order in
  // Pooltool's pinned bce1788 source before conversion.
  assert.equal(hash.digest('hex'), 'c73a1f9abb19a4c9b0146bbb6c84dcbdd14cdfe4999d8299f4effd8e70b1a28d');
  assert.equal(root.getObjectByName('legs').children.length, 2);
  assert.equal(root.getObjectByName('slate').material.name, 'cloth');
  assert.equal(root.getObjectByName('cushion_long').material.name, 'cloth');
  assert.equal(root.getObjectByName('diamonds').material.name, 'diamonds');
});

if (process.env.SHOWOOD_GLB_PATH) test('every component transform matches the installed reference', () => {
  const payload = readFileSync(process.env.SHOWOOD_GLB_PATH);
  assert.equal(createHash('sha256').update(payload).digest('hex'), POOL_ROYALE_SHOWOOD_PROFILE.sha256);
  const source = JSON.parse(payload.subarray(20, 20 + payload.readUInt32LE(12)));
  const table = createShowoodTemplate();
  for (const [i, node] of source.nodes.entries()) {
    const mesh = table.children[i];
    assert.equal(mesh.name, THREE.PropertyBinding.sanitizeNodeName(node.name));
    assert.deepEqual(mesh.position.toArray(), node.translation);
    assert.deepEqual(mesh.scale.toArray(), node.scale || [1, 1, 1]);
    assert.deepEqual(mesh.quaternion.toArray(), node.rotation || [0, 0, 0, 1]);
    const primitives = source.meshes[node.mesh].primitives;
    for (const [j, primitive] of primitives.entries()) {
      const material = (mesh.isMesh ? mesh : mesh.children[j]).material;
      assert.equal(material.name, source.materials[primitive.material].name);
    }
  }
});

test('table profile handles signed zero, unsorted strips, 16/32-bit and non-indexed surfaces', () => {
  for (const geometry of [
    new THREE.PlaneGeometry(2, 4, 260, 255),
    new THREE.CylinderGeometry(1, 2, 1, 24),
    new THREE.BoxGeometry().toNonIndexed()
  ]) {
    geometry.getAttribute('position').setX(0, -0);
    for (const sweepFaces of [false, true]) {
      const encoded = encodeGeometry(geometry, { sweepFaces });
      const restored = decodeGeometry(encoded);
      assert.deepEqual(restored.index?.array, geometry.index?.array);
      for (const [name, attr] of Object.entries(geometry.attributes)) {
        assert.deepEqual(restored.getAttribute(name).array, attr.array);
      }
    }
  }
});

const weave = {
  shadow: { r: 6, g: 53, b: 11 }, base: { r: 10, g: 80, b: 17 },
  accent: { r: 20, g: 98, b: 31 }, highlight: { r: 31, g: 121, b: 46 },
  sparkleScale: 1.08, strayScale: 1.06
};
test('first-frame weave samples the full cloth at the same coordinates, including row-wise fallback', () => {
  // 1418f104 introduced periodic edge bands. Check the whole tile against
  // that release and its untouched centre against the pre-blend generator.
  const tile = new Uint8ClampedArray(128 * 128 * 4);
  fillPoolCloth(tile, 128, weave);
  const centre = tile.filter((_, i) => {
    const x = Math.floor(i / 4) % 128, y = Math.floor(i / 512);
    return x >= 36 && x < 92 && y >= 36 && y < 92;
  });
  assert.equal(createHash('sha256').update(tile).digest('hex'), '0dbe9df029d9cdb27d4421ce022d0a9cec6d4e410f86d4ce3575f771303c7176');
  assert.equal(createHash('sha256').update(centre).digest('hex'), '693de30f80e69cca0124e04be8423146cb01e655c2e92e0852904c5b9af3093a');
  const preview = new Uint8ClampedArray(8 * 8 * 4);
  const complete = new Uint8ClampedArray(64 * 64 * 4);
  fillPoolCloth(preview, 8, weave, 8);
  fillPoolCloth(complete, 64, weave, 1, 0, 17);
  fillPoolCloth(complete, 64, weave, 1, 17);
  for (let i = 0; i < 64; i++) {
    const offset = (Math.floor(i / 8) * 64 + i % 8) * 8 * 4;
    assert.deepEqual(preview.subarray(i * 4, i * 4 + 4), complete.subarray(offset, offset + 4));
  }
});

test('one cloth worker per table shares colours and ignores a late message on unmount', t => {
  const saved = globalThis.Worker;
  const imageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(data, width, height) { Object.assign(this, { data, width, height }); }
  };
  t.after(() => { if (imageData) globalThis.ImageData = imageData; else delete globalThis.ImageData; });
  const requests = [];
  let worker;
  let terminated = false;
  globalThis.Worker = class {
    constructor() { worker = this; }
    postMessage(message) { requests.push(message); }
    terminate() { terminated = true; }
  };
  t.after(() => { if (saved) globalThis.Worker = saved; else delete globalThis.Worker; });
  const group = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const map = new THREE.Texture({ width: 128 });
    map.userData = { tone: 'green', weave };
    group.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ map })));
  }
  const stop = refinePoolCloth(group, 4096);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].target, 4096);
  worker.onmessage({ data: new Uint8ClampedArray(512 * 512 * 4) });
  assert.deepEqual(requests.map(job => job.size), [512, 4096]);
  const firstMap = group.children[0].material.map;
  for (const child of group.children) assert.equal(child.material.map.source, firstMap.source);
  stop();
  worker.onmessage({ data: new Uint8ClampedArray(4) });
  assert.equal(terminated, true);
  assert.equal(firstMap.image.width, 512);
  assert.equal(requests.length, 2);
});

test('the yarn-lit cloth keeps the selected dye without baking a second highlight grid', () => {
  const preview = new Uint8ClampedArray(128 * 128 * 4);
  const yarn = { ...weave, yarnRelief: true };
  const contrast = pixels => {
    const green = pixels.filter((_, i) => i % 4 === 1);
    const mean = green.reduce((s, x) => s + x, 0) / green.length;
    const variance = green.reduce((s, x) => s + (x - mean) ** 2, 0) / green.length;
    return { mean, deviation: Math.sqrt(variance) };
  };
  for (const step of [1, 8, 16]) {
    fillPoolCloth(preview, 128, weave, step);
    const old = contrast(preview);
    fillPoolCloth(preview, 128, yarn, step);
    const current = contrast(preview);
    assert.ok(Math.abs(current.mean - old.mean) < 3, 'keep the average dye');
    assert.ok(current.deviation > 1 && current.deviation < old.deviation / 3);
    const rows = new Uint8ClampedArray(preview.length);
    fillPoolCloth(rows, 128, yarn, step, 0, 43);
    fillPoolCloth(rows, 128, yarn, step, 43);
    assert.deepEqual(rows, preview);
  }
});
