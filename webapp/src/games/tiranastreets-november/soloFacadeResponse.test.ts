import {expect, it, vi} from 'vitest';
import * as T from 'three';
import {installCentralRelief} from './centralReliefMaterial';
import {retireSoloFacadeNormalDetail} from './soloFacadeNormalDetail';
import {loadSoloFacadeTextures, refreshSoloFacadeNormals} from './soloFacadeTextures';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

async function scene(){
  const materials = Array.from({length:8}, () => new T.MeshStandardMaterial());
  materials.forEach(m => m.userData.tiranaSoloFacadeOwner = true);
  installCentralRelief(materials[2], {value:1});
  const active = {high:false};
  const load = vi.fn(async () => new T.Texture());
  const normalDetail = {
    enabled: () => active.high,
    load: vi.fn(async () => new T.Texture({width:512,height:512}))
  };
  const context = {
    materials, worldTextures:new Set<T.Texture>(), maxAnisotropy:4,
    isDisposed:() => false, load, normalDetail
  };
  await loadSoloFacadeTextures(context);
  return {active,context};
}

it('restores all three matching scans on High entry without reloading albedos or duplicating pending work',async()=>{
  const {active,context} = await scene();
  const {materials,worldTextures,normalDetail,load} = context;
  const compile = materials.map(m=>m.onBeforeCompile);
  const keys = materials.map(m=>m.customProgramCacheKey);
  expect(normalDetail.load).not.toHaveBeenCalled();
  for (const pass of [1,2]){
    active.high = true;
    refreshSoloFacadeNormals(context);
    refreshSoloFacadeNormals(context);
    await tick();
    refreshSoloFacadeNormals(context);
    await tick();
    expect(normalDetail.load).toHaveBeenCalledTimes(3 * pass);
    expect(worldTextures.size).toBe(7);
    expect(materials.flatMap((m,i)=>m.normalMap ? [i] : [])).toEqual([2,3,6,7]);
    expect(materials[3].normalMap).toBe(materials[7].normalMap);
    active.high = false;
    retireSoloFacadeNormalDetail(materials,worldTextures);
    refreshSoloFacadeNormals(context);
    expect(worldTextures.size).toBe(4);
    expect(materials.every((m,i)=>m.onBeforeCompile===compile[i] && m.customProgramCacheKey===keys[i])).toBe(true);
  }
  expect(load).toHaveBeenCalledTimes(4);
});

it('rejects replaced and no longer owned albedos during a later High entry',async()=>{
  const {active,context} = await scene();
  const {materials,worldTextures,normalDetail} = context;
  materials[6].map = materials[4].map;
  worldTextures.delete(materials[3].map!);
  materials[2].userData.centralRelief = false;
  active.high = true;
  refreshSoloFacadeNormals(context);
  await tick();
  expect(normalDetail.load).not.toHaveBeenCalled();
});

it('keeps central trim and reuses the standard tangent normal sample without another texture lookup',async()=>{
  const {active,context} = await scene();
  active.high = true;
  refreshSoloFacadeNormals(context);
  await tick();
  const material = context.materials[2];
  const shader = {...T.ShaderLib.standard, uniforms:{}};
  material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0], {} as T.WebGLRenderer);
  const source = shader.fragmentShader;
  expect(material.customProgramCacheKey()).toContain(':central-neutral-relief-v1:solo-wall-response-v1');
  expect(source).toContain('centralHeightDerivative');
  expect(source).toContain('soloScan');
  expect(source).toContain('roughnessFactor = mix');
  expect(source).toContain('smoothstep(12., 56., length(vViewPosition))');
  const baseline = T.ShaderLib.standard.fragmentShader.replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps);
  const reads = (s:string)=>s.match(/texture(?:2D|Cube)?\s*\(/g)?.length;
  expect(reads(source)).toBe(reads(baseline));
});

it('keeps the sun shadow confined to active relief and leaves ambient and night light alone',()=>{
  const m=new T.MeshStandardMaterial(), quality={value:1};
  installCentralRelief(m,quality);
  const shader={...T.ShaderLib.standard, uniforms:{} as Record<string,T.IUniform>};
  m.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
  const source=shader.fragmentShader;
  const pass=source.slice(source.indexOf('#include <lights_fragment_end>'),source.indexOf('#include <aomap_fragment>'));
  expect(shader.uniforms.centralReliefEnabled).toBe(quality);
  expect(pass).toContain('#if NUM_DIR_LIGHTS == 1');
  expect(pass).toContain('centralReliefActive && cSun>0.');
  expect(pass).toContain('projectedTrimShade(directionalLights[0].direction,centralQ0,centralQ1');
  expect(pass).toContain('reflectedLight.directDiffuse*=');
  expect(pass).not.toMatch(/reflectedLight.indirect|totalEmissiveRadiance|texture/);
  m.dispose();
});
