import {expect, test} from 'vitest';
import * as T from 'three';
import {MappedNeighbourhood} from './MappedNeighbourhood';
import {EnvironmentMaterialRegistry} from '../tirana-environment/EnvironmentMaterialRegistry';
import {applyWindowLighting} from '../tirana-environment/windowLighting';

function compile(material:T.MeshStandardMaterial) {
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
  return shader;
}

test('streamed walls share their pane lighting with Racing without becoming glass colliders',()=>{
  const city=new MappedNeighbourhood(true,true);
  const {wall,glass}=city as unknown as {wall:T.MeshStandardMaterial;glass:T.MeshStandardMaterial};
  const scene=new T.Scene(), geometry=new T.PlaneGeometry();
  const registry=new EnvironmentMaterialRegistry(scene,m=>{
    if(m.userData.environmentWindow)applyWindowLighting(m);
  });
  try {
    scene.add(new T.Mesh(geometry,wall),new T.Mesh(geometry,glass));
    registry.update(0);
    expect(registry.materials).toEqual(new Set([wall,glass]));
    expect(registry.lights.size).toBe(0);
    expect(wall.userData.environmentWindow).toBeUndefined();
    expect(wall.userData.environmentLight).toBe('apartment');
    expect(wall.emissive.getHex()).toBe(0);
    const before=glass.customProgramCacheKey();
    city.setNightWindows();
    city.setNightWindows();
    expect(glass.customProgramCacheKey()).toBe(before);
    expect(wall.emissive.equals(glass.emissive)).toBe(true);
    expect(wall.emissiveIntensity).toBe(glass.emissiveIntensity);
    expect(wall.emissiveIntensity).toBe(wall.userData.nightIntensity);
    const near=compile(glass), far=compile(wall);
    expect(near.fragmentShader.match(/vec3 tiranaRoomLight\(/g)).toHaveLength(1);
    expect(near.fragmentShader).toContain('totalEmissiveRadiance *= tiranaRoomLight(bay)');
    expect(far.fragmentShader).toContain('vec3 projectedLight = vec3(0.)');
    expect(far.fragmentShader).toContain('tiranaRoomLight(style*32.+seed)*coverage*transmission');
    expect(far.fragmentShader).toContain('totalEmissiveRadiance *= projectedLight');
    // The facade still binds four texture slots. Seven scalar uniforms
    // track readiness and atlas layout, not additional texture samplers.
    const maps=['cityFacadeAtlas','cityFacadeResponse',
      'cityOrdinaryPlasterColor','cityOrdinaryPlasterResponse'];
    const flags=['cityFacadeAtlasReady','cityFacadeResponseReady',
      'cityOrdinaryPlasterReady','cityOrdinaryPlinthReady',
      'cityOrdinaryFiredReady','cityOrdinaryPanelReady'];
    const uniformKeys=[...maps,...flags,'cityOrdinaryPlasterAtlasHeight'].sort();
    expect(Object.keys(far.uniforms).sort()).toEqual(uniformKeys);
    expect([...far.fragmentShader.matchAll(/uniform sampler2D (city\w+);/g)]
      .map(match=>match[1]).sort()).toEqual(maps.slice().sort());
    expect([...far.fragmentShader.matchAll(/uniform float (city\w+);/g)]
      .map(match=>match[1]).sort()).toEqual([...flags,'cityOrdinaryPlasterAtlasHeight'].sort());
    // This synchronous Racing path compiles before any async textures arrive;
    // ordinary scan loading is disabled here. The fallback must not sample
    // unbound maps, and recompiles must share each live uniform reference.
    const uniforms=far.uniforms as Record<string,T.IUniform>;
    for(const name of maps)expect(uniforms[name].value).toBeNull();
    for(const name of flags)expect(uniforms[name].value).toBe(0);
    expect(uniforms.cityOrdinaryPlasterAtlasHeight.value).toBe(512);
    const recompiled=compile(wall).uniforms as Record<string,T.IUniform>;
    for(const name of uniformKeys)expect(recompiled[name]).toBe(uniforms[name]);
    scene.clear();
    registry.update(3);
    expect(registry.materials.size).toBe(0);
  } finally {geometry.dispose();registry.dispose();city.dispose();}
},30000);

test('plain shells stay dark and ordinary glass retains world-space occupancy',()=>{
  const city=new MappedNeighbourhood(true,false);
  try {
    const {wall,glass}=city as unknown as {wall:T.MeshStandardMaterial;glass:T.MeshStandardMaterial};
    city.setNightWindows();
    expect(wall.userData.environmentLight).toBeUndefined();
    expect(wall.emissive.getHex()).toBe(0);
    expect(glass.emissive.getHex()).not.toBe(0);
    const shader=compile(glass);
    expect(shader.fragmentShader).not.toContain('#define TIRANA_UPPER_PANES');
    expect(shader.fragmentShader).toContain('floor(roomPosition/');
  } finally {city.dispose();}
},30000);
