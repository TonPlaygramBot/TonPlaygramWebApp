import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {ORIGINAL_TURI_URL, selectedPlayerUrl} from './playerCatalog.mjs';
import {prepareTuriWardrobe} from './turiWardrobe.mjs';
import {prepareTuriPortrait, prepareTiranaPortrait, setTiranaPortraitDetail} from './turiPortrait.mjs';
import {turiPortraitSeamTexture} from './street-career/turiSurfaceContinuity.mjs';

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
  for (const prepare of [prepareTuriPortrait, prepareTiranaPortrait]) {
    const release = prepare(scene, {maxAnisotropy: 16, high: true});
    assert.deepEqual(capture(), keys);
    release();
  }
});

test('Tirana lights the corrected Hija atlas once and retains the original shader outside the city', async () => {
  const model = await load(selectedPlayerUrl());
  let head;
  model.traverse(o => {if (o.material?.name === 'Turi multi-view head') head = o;});
  const source = head.material;
  const shared = prepareTuriPortrait(model);
  const bakedKey = head.material.customProgramCacheKey();
  const baked = {...T.ShaderLib.standard};
  head.material.onBeforeCompile(baked);
  assert.doesNotMatch(baked.fragmentShader, /diffuseColor.rgb = totalEmissiveRadiance/);
  shared();
  const release = prepareTiranaPortrait(model, {maxAnisotropy: 2, high: true});
  const lit = {...T.ShaderLib.standard};
  head.material.onBeforeCompile(lit);
  assert.equal(head.material.emissiveMap.source, source.emissiveMap.source);
  assert.equal(head.material.emissiveMap.anisotropy, 2);
  assert.notEqual(head.material.customProgramCacheKey(), bakedKey);
  assert.equal(lit.fragmentShader.split('#include <emissivemap_fragment>').length, 2);
  const shade = lit.fragmentShader.indexOf('diffuseColor.rgb = totalEmissiveRadiance');
  assert.ok(shade > lit.fragmentShader.indexOf('nape * speckle'));
  assert.match(lit.fragmentShader, /beard \* \(1.0 - lip\) \* fleck/);
  assert.ok(shade < lit.fragmentShader.indexOf('#include <lights_physical_fragment>'));
  const normals = lit.vertexShader.indexOf('objectNormal = normalize(mix(');
  assert.ok(normals > 0 && normals < lit.vertexShader.indexOf('#include <skinnormal_vertex>'));
  // The loader fixture intentionally doesn't decode textures. Provide an
  // image-sized owned source view to exercise the actual canonical geometry,
  // emissive slot and ownership guard without replacing the original map.
  const colour=head.material.emissiveMap, originalSource=source.emissiveMap.source;
  const preparedSource=colour.source;
  colour.source=new T.Source({width:64,height:64});
  assert.equal(turiPortraitSeamTexture(head,model),colour);
  assert.equal(source.emissiveMap.source,originalSource);
  colour.source=preparedSource;
  release();
  assert.equal(head.material, source);
});

test('High filters only Hija’s colour maps up to the GPU limit, including live wardrobe clones', async () => {
  const model = await load(selectedPlayerUrl());
  for (const limit of [4, 12, 16, 32]) {
    const release = prepareTiranaPortrait(model, {maxAnisotropy: limit, high: true});
    const actor = clone(model);
    const maps = [];
    let normal;
    actor.traverse(o => {
      if (!o.isSkinnedMesh) return;
      maps.push(o.material.map || o.material.emissiveMap);
      if (o.material.normalMap) normal = o.material.normalMap;
    });
    assert.equal(maps.length, 3);
    assert.ok(maps.every(map => map.anisotropy === Math.min(limit, 16)));
    assert.equal(normal.anisotropy, Math.min(limit, 8));
    const versions = maps.map(map => map.version);
    setTiranaPortraitDetail(model, true);
    assert.deepEqual(maps.map(map => map.version), versions);
    setTiranaPortraitDetail(model, false);
    assert.ok(maps.every(map => map.anisotropy === Math.min(limit, 8)));
    setTiranaPortraitDetail(model, true);
    assert.ok(maps.every(map => map.anisotropy === Math.min(limit, 16)));
    setTiranaPortraitDetail(model, false);
    release(actor);
    setTiranaPortraitDetail(model, true);
    assert.ok(maps.every(map => map.anisotropy === Math.min(limit, 8)));
  }
});

test('Hija atlas correction chooses only the owned visible color slot and fails closed on unsafe copies',()=>{
 const texture=(width=2048,height=2048)=>({image:{width,height},colorSpace:T.SRGBColorSpace,userData:{}});
 const map=texture(), emissive=texture(), normal=texture();
 function fixture(count=130154,indexCount=288306){
  const mesh={
   isMesh:true,isSkinnedMesh:true,
   material:{name:'Turi multi-view head',userData:{humanSurfacePrepared:true},map,emissiveMap:emissive,normalMap:normal},
   geometry:{getAttribute:()=>({count}),getIndex:()=>({count:indexCount}),userData:{}}
  };
  return [mesh,{traverse(fn){fn(mesh)}}];
 }
 let [mesh,root]=fixture();
 assert.equal(turiPortraitSeamTexture(mesh,root),emissive);
 mesh.material.emissiveMap=undefined;
 assert.equal(turiPortraitSeamTexture(mesh,root),map); // diffuse-only legacy path
 [mesh,root]=fixture(46515,244644);
 assert.equal(turiPortraitSeamTexture(mesh,root),map);
 [mesh,root]=fixture();mesh.material.userData.humanSurfacePrepared=false;
 assert.equal(turiPortraitSeamTexture(mesh,root),undefined);
 [mesh,root]=fixture();mesh.material.emissiveMap=texture(4096,4096);
 assert.equal(turiPortraitSeamTexture(mesh,root),undefined);
 [mesh,root]=fixture();
 root.traverse=fn=>{fn(mesh);fn({isMesh:true,material:{map:emissive}})};
 assert.equal(turiPortraitSeamTexture(mesh,root),undefined);
 [mesh,root]=fixture();mesh.material.normalMap=emissive;
 assert.equal(turiPortraitSeamTexture(mesh,root),undefined);
 [mesh,root]=fixture();mesh.material.emissiveMap={...emissive,colorSpace:T.NoColorSpace};
 assert.equal(turiPortraitSeamTexture(mesh,root),undefined);
 [mesh,root]=fixture();mesh.material.emissiveMap={...emissive,userData:{turiSeamsRepaired:true}};
 assert.equal(turiPortraitSeamTexture(mesh,root),undefined);
 [mesh,root]=fixture(130294,288510);mesh.geometry.userData.turiOralSlit='c99d2b79-oral-v1';
 assert.equal(turiPortraitSeamTexture(mesh,root),undefined);
 assert.equal(emissive.image.width,2048);
});
