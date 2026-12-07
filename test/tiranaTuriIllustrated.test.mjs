import assert from 'node:assert/strict';
import test from 'node:test';
import {illustrateTuriMaterial} from '../webapp/src/games/tiranastreets-november/street-career/illustrateTuriMaterial.mjs';

function material(name, options={}) {
  return {
    name, isMeshStandardMaterial: true, map:{id:'original-atlas'},
    normalMap:{id:'original-bump'}, roughnessMap:{id:'original-roughness'},
    onBeforeCompile(shader){shader.fragmentShader+='\n// authored hook';},
    customProgramCacheKey(){return 'authored-v1';}, ...options,
  };
}

test('Turi head and clothing keep maps, hook, output stages and separate cache keys', () => {
  const keys=[];
  for(const name of ['Turi multi-view head','model']){
    const m=material(name),maps=[m.map,m.normalMap,m.roughnessMap];
    assert.equal(illustrateTuriMaterial(m),true);
    assert.equal(illustrateTuriMaterial(m),false);
    assert.equal(m.needsUpdate,true);
    maps.forEach((source,i)=>assert.equal([m.map,m.normalMap,m.roughnessMap][i],source));
    const shader={fragmentShader:[
      '#include <map_fragment>','#include <opaque_fragment>','#include <tonemapping_fragment>'
    ].join('\n')};
    m.onBeforeCompile(shader);
    const source=shader.fragmentShader;
    assert.equal(source.match(/float tpgPainted/g)?.length,1);
    assert.ok(source.includes('#include <map_fragment>'));
    assert.ok(source.includes('#include <tonemapping_fragment>'));
    assert.ok(source.includes('// authored hook'));
    keys.push(m.customProgramCacheKey());
  }
  assert.ok(keys.every(key=>key.startsWith('authored-v1|tpg-turi-illustrated-v2:')));
  assert.notEqual(keys[0],keys[1]);
});

test('beard strands, unrelated slots and unsupported materials stay unmodified', () => {
  for(const m of [material('Turi fine beard strands',{transparent:true}),material('NPC jacket'),
    material('model',{transparent:true}),material('model',{isMeshStandardMaterial:false})]){
    const hook=m.onBeforeCompile;
    assert.equal(illustrateTuriMaterial(m),false);
    assert.equal(m.onBeforeCompile,hook);
    assert.equal(m.customProgramCacheKey(),'authored-v1');
  }
});

test('close-range texture detail is restricted to Turi’s head and fades with texel footprint', () => {
  for(const [name,count] of [['Turi multi-view head',4],['model',0]]){
    const m=material(name);
    assert.equal(illustrateTuriMaterial(m),true);
    const shader={fragmentShader:'#include <opaque_fragment>'};
    m.onBeforeCompile(shader);
    assert.equal(shader.fragmentShader.match(/textureGrad\(map/g)?.length??0,count);
    assert.equal(shader.fragmentShader.includes('1.0-smoothstep(1.9,4.0,tpgTexelsPerPixel)'),count>0);
    assert.equal(shader.fragmentShader.includes('tpgResidual'),count>0);
  }
});
