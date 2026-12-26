// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {applyStreetWeathering,UrbanRoadCells} from './UrbanRoadCells';
import {closeStreetRange} from './closeStreetScan';
function shaderFor(pavement:boolean,treeRim=false){
 const m=new T.MeshStandardMaterial();
 applyStreetWeathering(m,.22,pavement,false,treeRim);
 const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(shader,{} as T.WebGLRenderer);
 const result={fragment:shader.fragmentShader,vertex:shader.vertexShader,key:m.customProgramCacheKey()};
 m.dispose();return result;
}
it('routes the joint-free original scan only to the existing curb material channel',()=>{
 const sidewalk=shaderFor(true),rim=shaderFor(true,true),asphalt=shaderFor(false);
 for(const {fragment,key} of [sidewalk,rim]){
  expect(fragment).toContain('bool curbFace=vCorridorMaterial.x>30.5;');
  expect(fragment).toContain('curbFace?curbSampleUv:vMapUv');
  expect(fragment).toContain('curbFace?curbSampleUv:vNormalMapUv');
  expect(fragment).toContain('curbFace?curbSampleUv:vRoughnessMapUv');
  expect(fragment).toContain('normalScale*(curbFace?curbFlip:vec2(1.))');
  expect(fragment).toContain('vPaving.xy/vec2(.90,.39)');
  expect(key).toContain('v20-curb-relief-pavement');
 }
 expect(asphalt.fragment).not.toContain('curbSampleUv');
 expect(asphalt.key).toBe('tirana-shared-street-weathering-v18-asphalt-0-0');
 expect(rim.vertex).toContain('vTreeBrickUv=treeBrickUv');
});


const capable = {isWebGL2:true, maxTextures:16, precision:'highp'};
function closeShader(pavement: boolean, capabilities=capable, treeRim=false) {
 const m = new T.MeshStandardMaterial();
 const range = {value:closeStreetRange('balanced')};
 applyStreetWeathering(m,.22,pavement,true,treeRim,undefined,range);
 const shader = {...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(shader,{capabilities} as unknown as T.WebGLRenderer);
 const result = {fragment:shader.fragmentShader, uniforms:shader.uniforms, key:m.customProgramCacheKey(), range};
 m.dispose();
 return result;
}

it('samples the three resident channels together with signed derivatives, without adding a sampler',()=>{
 for(const pavement of [false,true]) {
  const {fragment,uniforms,key,range} = closeShader(pavement);
  expect(key).toContain('close-scan-v1');
  expect(uniforms.closeStreetRange).toBe(range);
  expect(fragment).toContain('#if defined(USE_MAP) && defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_ROUGHNESSMAP)');
  for(const channel of ['map','roughnessMap','normalMap'])
   expect(fragment).toContain('textureGrad('+channel+',scanUv,scanDx,scanDy)');
  const fallback = closeShader(pavement,{...capable,maxTextures:8});
  const samplers = (code:string) => code.match(/uniform sampler2D [^;]+;/g);
  expect(samplers(fragment)).toEqual(samplers(fallback.fragment));
  expect(fragment).toContain('clamp(response,roughness*.76,roughness)');
  if(pavement){
   expect(fragment).toContain('scanTile=tile; scanBond=uv;');
   expect(fragment).toContain('scanSign*span/scanTile');
   expect(fragment).toContain('curbFace?curbSampleUv:vMapUv');
  } else {
   expect(fragment).toContain('vStreetBands > .5 && !concreteRoad && !compactedRoad');
   expect(fragment).toContain('transpose(scanAxes)*relief');
   expect(fragment).toContain('mapN.xy * normalScale + asphaltTilt');
  }
 }
});

it('keeps the original program on limited renderers, non-city callers and tree rims',()=>{
 for(const caps of [{...capable,isWebGL2:false},{...capable,maxTextures:8},{...capable,precision:'mediump'}]){
  for(const pavement of [false,true])expect(closeShader(pavement,caps).fragment).not.toContain('closeStreetWeight');
 }
 expect(closeShader(true,capable,true).fragment).not.toContain('closeStreetWeight');
 expect(shaderFor(false).fragment).not.toContain('closeStreetWeight');
});

it('limits near samples on mobile and retires the range on disposal',()=>{
 const roads = new UrbanRoadCells(false,true);
 const range = roads['closeRange'];
 try{
  expect(range.value).toBe(0);
  roads.setSurfaceDetail('high');
  expect(range.value).toBe(17);
  roads.setSurfaceDetail('balanced');
  expect(range.value).toBe(6);
  roads.setSurfaceDetail('battery');
  expect(range.value).toBe(0);
  roads.setSurfaceDetail('high');
 }finally{roads.dispose();}
 roads.setSurfaceDetail('high');
 expect(range.value).toBe(0);
});
