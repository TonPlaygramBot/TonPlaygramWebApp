import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import sharp from '../webapp/node_modules/sharp/lib/index.js';
import {Texture} from '../webapp/node_modules/three/build/three.module.js';
import {HumanModelLoader, fillTuriNormalGutters, prepareTuriBodyNormals} from '../webapp/src/games/tiranastreets/HumanModelLoader.ts';

test('body normals protect adjacent edge texels only, without flooding or wrapping rows', () => {
  const data = new Uint8ClampedArray(16 * 4);
  for (let i = 0; i < 16; i++) data.set([104, 127, 224, 197], i * 4);
  data.set([0, 0, 0, 255], 4 * 4);
  data.set([123, 137, 255, 197], 8 * 4);
  const before = data.slice();
  fillTuriNormalGutters({width: 4, height: 4, data});
  for (let i = 0; i < 16; i++) {
    const expected = [0, 1, 4, 5, 9].includes(i) ? [128, 128, 255, before[4 * i + 3]] : before.slice(i * 4, i * 4 + 4);
    assert.deepEqual([...data.slice(i * 4, i * 4 + 4)], [...expected]);
  }
});

// Bilinearly sample the GLB's 768px tangent atlas at actual arm UV splits.
// Measure deviation from tangent +Z, not screen-space colour differences.
function armDeviation(geometry, data) {
  const {position, uv} = geometry.attributes;
  const groups = new Map(), angles = [];
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getX(i)) <= .27) continue;
    const key = [position.getX(i), position.getY(i), position.getZ(i)].join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  }
  for (const ids of groups.values()) if (ids.length > 1) for (const i of ids) {
    const x = 768 * uv.getX(i) - .5, y = 768 * uv.getY(i) - .5;
    const n = [-127.5, -127.5, -127.5];
    for (let u = Math.floor(x); u <= Math.floor(x) + 1; u++) for (let v = Math.floor(y); v <= Math.floor(y) + 1; v++) {
      const weight = (1 - Math.abs(x - u)) * (1 - Math.abs(y - v));
      const index = ((v + 768) % 768 * 768 + (u + 768) % 768) * 4;
      for (let c = 0; c < 3; c++) n[c] += weight * data[index + c];
    }
    angles.push(Math.atan2(Math.hypot(n[0], n[1]), n[2]) * 180 / Math.PI);
  }
  angles.sort((a, b) => a - b);
  return {samples: angles.length, p95: angles[Math.floor(.95 * angles.length)]};
}

test('the game loader corrects only the original Turi body normals and shares the prepared source', async t => {
  const bytes = await readFile(new URL('../webapp/public/assets/tirana-streets/players/turi.glb', import.meta.url));
  const loader = new HumanModelLoader();
  t.after(() => loader.dispose());
  const old = globalThis.document;
  t.after(() => { if (old === undefined) delete globalThis.document; else globalThis.document = old; });
  let patched, drawn, draws = 0;
  const canvas = {getContext: () => ({
    drawImage(image) { draws++; drawn = image; },
    getImageData() { return {width: 768, height: 768, data: pixels.slice()}; },
    putImageData(image) { patched = image.data; }
  })};
  globalThis.document = {createElement: () => canvas};
  const originals = [];
  let pixels;
  loader.register(parser => ({name: 'TestTuriEmbeddedNormals', async loadTexture(i) {
    const def = parser.json.images[parser.json.textures[i].source];
    if (i === 0) pixels = await sharp(Buffer.from(await parser.getDependency('bufferView', def.bufferView)))
      .ensureAlpha().raw().toBuffer().then(data => new Uint8ClampedArray(data));
    const map = new Texture({width: 768, height: 768});
    map.name = def.name;
    originals[i] = map.source;
    return map;
  }}));
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  let body, face;
  gltf.scene.traverse(node => {
    if (node.material?.name === 'model') body = node;
    if (node.material?.name === 'Turi multi-view head') face = node;
  });
  const texture = body.material.normalMap;
  assert.equal(draws, 1);
  assert.equal(drawn, originals[0].data);
  assert.equal(texture.image, canvas);
  assert.notEqual(texture.source, originals[0]);
  assert.equal(texture.clone().source, texture.source);
  assert.equal(body.material.map.source, originals[1]);
  assert.equal(body.material.roughnessMap.source, originals[2]);
  assert.equal(face.material.normalMap.source, originals[3]);
  const before = armDeviation(body.geometry, pixels), after = armDeviation(body.geometry, patched);
  t.diagnostic(JSON.stringify({before, after}));
  assert.ok(before.samples > 2000 && before.p95 > 50 && after.p95 < 7);
  prepareTuriBodyNormals(gltf);
  assert.equal(draws, 1, 'shared or repeated preparation must not process the canvas again');

  // Simulate a freshly decoded actor in a WebView with canvas access disabled.
  const fallback = new Texture({width: 768, height: 768});
  fallback.name = texture.name;
  const source = fallback.source;
  body.material.normalMap = fallback;
  canvas.getContext = () => { throw new Error('readback disabled'); };
  assert.doesNotThrow(() => prepareTuriBodyNormals(gltf));
  assert.equal(fallback.source, source);
  assert.equal(fallback.version, 0);
  assert.equal(fallback.userData.turiGuttersFilled, undefined);
});
