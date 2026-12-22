// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {applyStreetWeathering} from './UrbanRoadCells';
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
  expect(key).toContain('v19-curb-scan-pavement');
 }
 expect(asphalt.fragment).not.toContain('curbSampleUv');
 expect(asphalt.key).toBe('tirana-shared-street-weathering-v18-asphalt-0-0');
 expect(rim.vertex).toContain('vTreeBrickUv=treeBrickUv');
});
