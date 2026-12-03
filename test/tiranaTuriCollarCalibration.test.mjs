import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {prepareHumanMaterials} from '../webapp/src/games/tiranastreets-november/street-career/humanMaterials.mjs';
import {applyTuriCollarPatch} from '../webapp/src/games/tiranastreets-november/street-career/turiSurfaceContinuity.mjs';
import {TURI_COLLAR_PATCH} from '../webapp/src/games/tiranastreets-november/street-career/turiCollarPatch.mjs';

const size=2048;
function collarFixture(){
  const records=Buffer.from(TURI_COLLAR_PATCH,'base64');
  const pixels=new Uint8ClampedArray(size*size*4),offsets=new Set();
  for(let j=0;j<records.length;j+=9){
    const i=4*records.readUIntLE(j,3);
    assert.ok(!offsets.has(i));offsets.add(i);
    pixels.set([...records.subarray(j+3,j+6),255],i);
  }
  return {records,pixels,offsets};
}

test('matched source atlas changes exactly the listed RGB texels; alpha and all other pixels survive',()=>{
  const {records,pixels,offsets}=collarFixture();
  const before=pixels.slice();
  assert.equal(applyTuriCollarPatch(pixels,size,size),726);
  for(let j=0;j<records.length;j+=9){
    const i=4*records.readUIntLE(j,3);
    assert.deepEqual([...pixels.subarray(i,i+4)],[...records.subarray(j+6,j+9),255]);
  }
  for(let i=0;i<pixels.length;i+=4){
    assert.equal(pixels[i+3],before[i+3]);
    if(!offsets.has(i))assert.equal(pixels[i]|pixels[i+1]|pixels[i+2],0);
  }
});
test('unrecognized or changed body atlas is left intact; JPEG decode rounding is tolerated',()=>{
  const {pixels,offsets}=collarFixture();
  for(const i of [...offsets].slice(0,50))pixels[i]=0;
  assert.equal(applyTuriCollarPatch(pixels,size,size),0);
  assert.equal(pixels[[...offsets][0]],0);
  const supported=collarFixture();
  for(const i of supported.offsets)supported.pixels[i+1]+=2;
  assert.equal(applyTuriCollarPatch(supported.pixels,size,size),726);
  assert.equal(applyTuriCollarPatch(new Uint8ClampedArray(4),1,1),0);
});
test('active November materials preserve the shipped Turi body geometry and image source',async()=>{
  const file=new URL('../webapp/public/assets/tirana-streets/players/turi.glb',import.meta.url);
  const data=await readFile(file);
  const loader=new GLTFLoader();loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const model=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  let body,head;
  model.scene.traverse(o=>{if(o.material?.name==='model')body=o;if(o.material?.name==='Turi multi-view head')head=o;});
  const g=body.geometry,bodyMaterial=body.material,headMaterial=head.material, source=bodyMaterial.map.source;
  assert.equal(g.getAttribute('position').count,46515);assert.equal(g.index.count,244644);
  const release=prepareHumanMaterials(model.scene);
  assert.equal(body.geometry,g);assert.notEqual(body.material,bodyMaterial);
  assert.equal(source,bodyMaterial.map.source);
  release();assert.equal(body.material,bodyMaterial);assert.equal(head.material,headMaterial);
});
