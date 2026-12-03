import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildContainer1700} from '../assets-source/tirana-recycling-container/container-1700.mjs';

const model = JSON.parse(readFileSync(new URL('../webapp/public/assets/tirana-streets/environment/civic/recycling-1700l.gltf', import.meta.url), 'utf8'));
const {meshes} = buildContainer1700();
const buffer = Buffer.from(model.buffers[0].uri.split(',')[1], 'base64');
const unpack = index => {
  const a = model.accessors[index], v = model.bufferViews[a.bufferView];
  const size = a.componentType === 5126 ? 4 : 2;
  const elements = a.count * (a.type === 'VEC3' ? 3 : 1);
  assert.equal(v.byteOffset % 4, 0);
  assert.equal(v.byteLength, elements * size);
  assert.ok(v.byteOffset + v.byteLength <= buffer.length);
  return Array.from({length: elements}, (_,i) => size === 4
    ? buffer.readFloatLE(v.byteOffset + i * size) : buffer.readUInt16LE(v.byteOffset + i * size));
};

test('four material scenes share six batches within the geometry budget', () => {
  assert.equal(model.asset.version, '2.0');
  assert.equal(model.scenes.length, 4);
  assert.equal(model.buffers.length, 1);
  assert.equal(buffer.length, model.buffers[0].byteLength);
  assert.ok(buffer.length <= 96 * 1024);
  assert.ok(!model.images && !model.textures);
  assert.equal(new Set(model.scenes.map(s => s.name)).size, 4);
  const baseline = model.meshes[0].primitives.map(({attributes,indices}) => ({attributes,indices}));
  const paintPairs = new Set();
  model.scenes.forEach((scene,i) => {
    const {primitives} = model.meshes[model.nodes[scene.nodes[0]].mesh];
    assert.equal(primitives.length, 6);
    assert.deepEqual(primitives.map(({attributes,indices}) => ({attributes,indices})), baseline);
    paintPairs.add(primitives[0].material+':'+primitives[2].material);
  });
  assert.equal(paintPairs.size,4);
  assert.equal(baseline.reduce((n,p)=>n+model.accessors[p.indices].count/3,0),1968);
});

test('glTF indexed positions and normals reproduce the authored mesh', () => {
  for(const [j,g] of Object.values(meshes).entries()){
    const q = model.meshes[0].primitives[j], p = unpack(q.attributes.POSITION);
    const n = unpack(q.attributes.NORMAL), ix = unpack(q.indices);
    assert.equal(ix.length*3,g.position.length);
    assert.equal(p.length,n.length);
    ix.forEach((k,i) => {
      assert.ok(k*3+2<p.length);
      for(let u=0;u<3;u++){
        assert.ok(Math.abs(p[k*3+u]-g.position[i*3+u])<1e-6);
        assert.ok(Math.abs(n[k*3+u]-g.normal[i*3+u])<1e-6);
      }
    });
  }
  assert.equal(Math.min(...Object.values(meshes).flatMap(m=>m.position.filter((_,i)=>i%3===1))),0);
});
