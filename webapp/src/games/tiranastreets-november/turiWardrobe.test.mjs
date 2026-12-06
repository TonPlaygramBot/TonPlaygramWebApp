import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TURI_OUTFITS, TURI_OUTFIT_KEY, normalizeTuriOutfit, selectTuriOutfit,
  selectedTuriOutfit, prepareTuriWardrobe } from './turiWardrobe.mjs';

const fixture = () => {
  const body = {name:'model',isMeshStandardMaterial:true,map:{identity:'body-map'},customProgramCacheKey:()=> 'old',
    onBeforeCompile(shader) {shader.existingHook = true;}};
  const face = {name:'Turi multi-view head',map:{identity:'face-map'}};
  const beard = {name:'Turi fine beard strands'};
  const object = { isSkinnedMesh:true,material:[body,face,beard],geometry:{identity:'original-vertices'},skeleton:{identity:'original-rig'} };
  const root = {traverse(visit) { visit(object); }};
  const shader = { vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>',uniforms:{} };
  return {body,face,beard,object,root,shader};
};
test('selection rejects unknown values and exposes default and three distinct choices', () => {
  const choices = TURI_OUTFITS.map(choice => choice.id);
  assert.deepEqual(choices, ['original','navy','olive','stone']);
  assert.equal(normalizeTuriOutfit(undefined),'original');
  assert.equal(normalizeTuriOutfit('../../other-character'),'original');
  assert.equal(new Set(TURI_OUTFITS.map(x=>x.top.join(','))).size, choices.length);
});
test('storage saves only a known wardrobe ID; isolated module instance restores it', async t => {
  const values = new Map();
  const prior = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)
  }});
  try {
    assert.equal(selectTuriOutfit('olive'),'olive');
    assert.equal(values.get(TURI_OUTFIT_KEY),'olive');
    assert.equal((await import('./turiWardrobe.mjs?fresh-test')).selectedTuriOutfit(),'olive');
    assert.equal(selectTuriOutfit('unknown'),'original');
    assert.equal(selectedTuriOutfit(),'original');
  } finally {
    if(prior) Object.defineProperty(globalThis,'localStorage',prior);
    else delete globalThis.localStorage;
  }
});
test('only the known body is affected, original is a shader no-op, selection updates a uniform in place', () => {
  const {body,face,beard,object,root,shader} = fixture();
  const before = [...object.material];
  const controller = prepareTuriWardrobe(root);
  body.onBeforeCompile(shader);
  assert.equal(shader.existingHook,true);
  assert.match(shader.vertexShader,/vTuriWardrobeRest = position/);
  assert.match(shader.fragmentShader,/if \(uTuriWardrobeBlend > 0\.0\)/);
  assert.match(body.customProgramCacheKey(),/old.*turi-clothing/);
  assert.equal(shader.uniforms.uTuriWardrobeBlend.value,0);
  const uniform = shader.uniforms.uTuriWardrobeTop;
  controller.set('navy');
  assert.equal(shader.uniforms.uTuriWardrobeTop,uniform);
  assert.deepEqual(uniform.value,TURI_OUTFITS.find(o=>o.id==='navy').top);
  assert.equal(shader.uniforms.uTuriWardrobeBlend.value,1);
  controller.set('original');
  assert.equal(shader.uniforms.uTuriWardrobeBlend.value,0);
  assert.equal(controller,prepareTuriWardrobe(root));
  assert.deepEqual(object.material,before);
  assert.equal(face.onBeforeCompile,undefined);
  assert.equal(beard.onBeforeCompile,undefined);
  assert.equal(face.map.identity,'face-map');
  assert.equal(object.skeleton.identity,'original-rig');
});
test('does not alter unknown character or a model with ambiguous matching body slots', () => {
  const {object,body,root,shader} = fixture();
  const before = body.onBeforeCompile;
  object.material.pop();object.material.pop();
  prepareTuriWardrobe(root,'stone');
  assert.equal(body.onBeforeCompile,before);
  assert.equal(shader.uniforms.uTuriWardrobeBlend,undefined);
  object.material.push({name:'Turi multi-view head'}, {...body});
  prepareTuriWardrobe(root,'stone');
  assert.equal(body.onBeforeCompile,before);
});
test('lobby selector and playable render template share the outfit without modifying the loadout or remounting preview', () => {
  const file = name => readFileSync(new URL(name,import.meta.url),'utf8');
  assert.match(file('./PlayerPicker.tsx'),/outfit=\{outfit\}.*onState=\{onPreview\}/);
  assert.match(file('./PlayerPicker.tsx'),/selectStartingLoadout\(loadout\)/);
  assert.match(file('./PlayerPreview.tsx'),/swapOutfit\.current\?\.\(outfit\)/);
  assert.doesNotMatch(file('./PlayerPreview.tsx'),/loadPlayerModelBytes|GLTFLoader/);
  assert.match(file('./PlayerPreview.tsx'),/buildCartoonHuman\('local-player','civilian',true,choice\)/);
  assert.match(file('./cityBaseRenderer.ts'),/buildCartoonHuman\(name,'civilian',turi,turi\?selectedTuriOutfit\(\)/);
  assert.match(file('./PlayerPreview.tsx'),/\},\[url,label,onState\]\)/);
  assert.match(file('./cityBaseRenderer.ts'),/name===.local-player.\)prepareTuriWardrobe\(wrapper,selectedTuriOutfit\(\)\)/);
});
