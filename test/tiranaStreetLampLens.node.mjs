import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
const file=await readFile(new URL('../webapp/src/games/tirana-environment/UrbanLighting.ts',import.meta.url),'utf8');
const text=file.slice(file.indexOf('export function finishStreetLampLens'),file.indexOf('// Two reusable close-up kits.'));
const fn=new Function(stripTypeScriptTypes(text.replace('export function','function'),{mode:'transform'})+'\nreturn finishStreetLampLens;')();
test('diffuser uses original UV and underside only; no texture or added sampler',()=>{
 const material={};fn(material);const s={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>',uniforms:{}};
 material.onBeforeCompile(s);
 assert.match(s.vertexShader,/vLampLensUV=uv; vLampLensFace=step\(\.5,-normal\.y\)/);
 assert.match(s.fragmentShader,/vLampLensFace\*\(1\.-smoothstep\(\.12,\.48,lampFootprint\)\)/);
 assert.match(s.fragmentShader,/vec2\(6\.,3\.\)/);
 assert.doesNotMatch(s.fragmentShader,/sampler2D|texture2D|textureGrad/);
 assert.deepEqual(s.uniforms,{});
 assert.equal(material.customProgramCacheKey(),'tirana-streetlamp-lens-v1');
});
test('visual LED emissive pattern mean stays near one and fades to exact original',()=>{
 const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 for(const footprint of [.001,.04,.12,.2,.32,.4,.48,1]){
  const fade=1-smooth(.12,.48,footprint),aa=Math.max(.003,Math.min(.24,footprint*.55));
  let sum=0;
  for(let i=0;i<200;i++)for(let j=0;j<200;j++){
   const r=Math.hypot((i+.5)/200-.5,(j+.5)/200-.5),core=1-smooth(.25-aa,.25+aa,r);
   const e=1+fade*(.32*core-.063);
   assert.ok(e>=.937-1e-8&&e<=1.257+1e-8);
   if(footprint>=.48)assert.equal(e,1);
   sum+=e;
  }
  assert.ok(Math.abs(sum/40000-1)<.004);
 }
 assert.match(file,/this\.bulb\.emissiveIntensity=street\*this\.bulb\.userData\.nightIntensity/);
 assert.match(file,/finishStreetLampLens\(this\.bulb\);/);
});
