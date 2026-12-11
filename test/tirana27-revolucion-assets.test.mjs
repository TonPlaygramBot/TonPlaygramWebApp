import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gear } from '../webapp/src/games/tiranastreets-november/revolucion/gear.mjs';

const root = new URL('../webapp/public/assets/tirana-streets/revolucion/', import.meta.url);
const asset = name => readFileSync(new URL(name, root));

test('the handheld models have the names, real-world scale and UVs used by the renderer', () => {
  const bytes = asset('produce.glb');
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const model = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  assert.ok(model.buffers.every(buffer => !buffer.uri), 'geometry must be self-contained');
  for (const [name, width] of [['Egg', .066], ['Tomato', .12], ['Calyx', .078]]) {
    const node = model.nodes.find(n => n.name === name);
    assert.ok(node, name);
    const { attributes } = model.meshes[node.mesh].primitives[0];
    const { count, min, max } = model.accessors[attributes.POSITION];
    assert.ok(Math.abs(max[0] - min[0] - width) < .005, name);
    assert.equal(model.accessors[attributes.NORMAL].count, count, name);
    assert.equal(model.accessors[attributes.TEXCOORD_0].count, count, name);
  }
});

test('street sculptures and wearable gear use transparent PNGs with source credits', () => {
  const credits = asset('CREDITS.md').toString();
  const icons = gear.map(({ id }) => 'gear-' + id + '.png');
  for (const file of ['glass-art.png', 'stone-art.png', 'cheer-bat.png', ...icons]) {
    const png = asset(file);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', file);
    assert.equal(png.toString('ascii', 12, 16), 'IHDR', file);
    assert.ok(png.readUInt32BE(16) >= 256 && png.readUInt32BE(20) >= 256, file);
    // IHDR color types 4 and 6 carry alpha. Indexed PNGs can store it in tRNS.
    assert.ok([4, 6].includes(png[25]) || (png[25] === 3 && png.includes('tRNS')), file);
    assert.ok(credits.includes(file), file);
  }
});

test('the locally served images and audio are present with source credits', () => {
  const credits = asset('CREDITS.md').toString();
  for (const file of ['fruit-normal.jpg', 'fruit-rough.jpg', 'paper-height.jpg']) {
    assert.equal(asset(file).readUInt16BE(), 0xffd8, file);
    assert.ok(credits.includes(file), file);
  }
  const audio = asset('audio/street-art.mp3');
  assert.ok(audio.toString('ascii', 0, 3) === 'ID3' || (audio.readUInt16BE() & 0xffe0) === 0xffe0);
  assert.ok(asset('audio/CREDITS.md').includes('street-art.mp3'));
});
