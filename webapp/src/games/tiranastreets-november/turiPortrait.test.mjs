import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {ORIGINAL_TURI_URL, selectedPlayerUrl} from './playerCatalog.mjs';
import {prepareTuriWardrobe} from './turiWardrobe.mjs';
import {prepareTuriPortrait} from './turiPortrait.mjs';

async function load(url) {
  const bytes = await readFile(new URL('../../../public' + url, import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({name: 'EXT_texture_webp', loadTexture: async () => new T.Texture()}));
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  return scene;
}

test('the portrait correction stays on Hija’s skinned head and survives a playable skeleton clone', async () => {
  const scene = await load(selectedPlayerUrl());
  let head, hands, body;
  scene.traverse(o => {
    if (o.material?.name === 'model') body = o;
    if (o.material?.name === 'Turi multi-view head') head = o;
    if (o.material?.name === 'Turi original hands') hands = o;
  });
  const bodyMaterial = body.material;
  const handGeometry = hands.geometry;
  const handMaterial = hands.material;
  const {geometry, material} = head;
  const release = prepareTuriPortrait(scene);
  const outfit = prepareTuriWardrobe(scene, 'navy');
  const actor = clone(scene);
  const posed = actor.getObjectByName(head.name);
  assert.equal(posed.material, head.material);
  assert.notEqual(posed.material, material);
  assert.equal(posed.material.emissiveMap.source, material.emissiveMap.source);
  for (const attr of ['position','uv','skinIndex','skinWeight']) {
    assert.deepEqual(posed.geometry.attributes[attr].array, geometry.attributes[attr].array);
  }
  const key = posed.material.customProgramCacheKey();
  assert.notEqual(key, material.customProgramCacheKey());
  const shader = {...T.ShaderLib.standard};
  posed.material.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.indexOf('vTuriRest = position;') > 0);
  assert.ok(shader.vertexShader.indexOf('vTuriRest = position;') < shader.vertexShader.indexOf('#include <skinning_vertex>'));
  assert.ok(shader.fragmentShader.includes('#include <emissivemap_fragment>'));
  assert.equal(shader.fragmentShader.split('totalEmissiveRadiance -= bridge').length, 2);
  assert.match(shader.fragmentShader, /if \(gl_FrontFacing\) totalEmissiveRadiance \+= side \* lift/);
  assert.match(shader.fragmentShader, /gl_FrontFacing \&\& vTuriRest.z < -0.040 \&\& vTuriRest.y < 1.536/);
  assert.equal(shader.fragmentShader.split("nape * speckle").length, 2);
  const sleeve = {...T.ShaderLib.standard};
  const skinnedHands = actor.getObjectByName(hands.name);
  skinnedHands.material.onBeforeCompile(sleeve);
  assert.equal(skinnedHands.geometry, handGeometry);
  assert.notEqual(skinnedHands.material.customProgramCacheKey(), handMaterial.customProgramCacheKey());
  const taper = sleeve.vertexShader.indexOf('transformed -= radial');
  assert.ok(taper > 0 && taper < sleeve.vertexShader.indexOf('#include <skinning_vertex>'));
  assert.equal(sleeve.fragmentShader, T.ShaderLib.standard.fragmentShader);
  const cloth = actor.getObjectByName(body.name);
  const dressed = {...T.ShaderLib.standard, uniforms: {}};
  cloth.material.onBeforeCompile(dressed);
  assert.notEqual(cloth.material.customProgramCacheKey(), skinnedHands.material.customProgramCacheKey());
  assert.match(dressed.vertexShader, /transformed -= radial/);
  assert.equal(dressed.uniforms.uTuriWardrobeBlend.value, 1);
  outfit.set('original');
  assert.equal(dressed.uniforms.uTuriWardrobeBlend.value, 0);
  actor.traverse(o => {
    if (o.isMesh && o !== posed) assert.notEqual(o.material.customProgramCacheKey(), key);
  });
  let releases = 0;
  posed.material.addEventListener('dispose', () => releases++);
  release(actor);
  release(actor);
  assert.equal(releases, 1);
  assert.equal(cloth.material, bodyMaterial);
  assert.equal(skinnedHands.material, handMaterial);
  assert.equal(head.material, material);
  assert.equal(posed.material, material);
  assert.equal(posed.geometry, geometry);
});

test('legacy Turi keeps the original shaders', async () => {
  const scene = await load(ORIGINAL_TURI_URL);
  const capture = () => {
    const result = [];
    scene.traverse(o => {if (o.isMesh) result.push(o.material.customProgramCacheKey());});
    return result;
  };
  const keys = capture();
  assert.ok(keys.length);
  const release = prepareTuriPortrait(scene);
  assert.deepEqual(capture(), keys);
  release();
});
