// @vitest-environment node
import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {EnvironmentMaterials} from './EnvironmentMaterials';
import {grassSurface} from './grassSurface';

function compile(material:T.MeshStandardMaterial){
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  return shader;
}

it('projects all three grass channels across terrain seams and keeps the city height pass intact',()=>{
  const manager=new EnvironmentMaterials(false);
  try{
    const terrain=manager.create('grass_path_2'),shader=compile(terrain);
    expect(shader.vertexShader).toContain('modelMatrix * vec4(transformed,1.)');
    expect(shader.vertexShader).toContain('#include <project_vertex>');
    expect(shader.fragmentShader).toContain('texture2D(map, grassUV)');
    expect(shader.fragmentShader).toMatch(/normalMap,\s*grassUV/);
    expect(shader.fragmentShader).toMatch(/roughnessMap,\s*grassUV/);
    expect(compile(manager.create('asphalt_02')).fragmentShader).toBe(T.ShaderLib.standard.fragmentShader);
  }finally{manager.dispose();}
});

it('shares one seamless mipmapped field until the last terrain or park is released',()=>{
  const terrain=new T.MeshStandardMaterial(),park=new T.MeshStandardMaterial();
  grassSurface(terrain);grassSurface(park);
  const field=compile(terrain).uniforms.tiranaGrass.value as T.DataTexture;
  expect(compile(park).uniforms.tiranaGrass.value).toBe(field);
  expect([field.wrapS,field.wrapT]).toEqual([T.RepeatWrapping,T.RepeatWrapping]);
  expect(field.generateMipmaps).toBe(true);
  const released=vi.fn();field.addEventListener('dispose',released);
  terrain.dispose();terrain.dispose();
  expect(released).not.toHaveBeenCalled();
  park.dispose();park.dispose();
  expect(released).toHaveBeenCalledTimes(1);
});

it('park grass samples a lawn, keeps the normal and roughness registered, and leaves default terrain intact',()=>{
  const park=new T.MeshStandardMaterial(),terrain=new T.MeshStandardMaterial();
  grassSurface(park,'park');grassSurface(terrain);
  try{
    const p=compile(park),t=compile(terrain);
    expect(park.customProgramCacheKey()).not.toBe(terrain.customProgramCacheKey());
    expect(p.uniforms.tiranaGrass.value).toBe(t.uniforms.tiranaGrass.value);
    expect(p.fragmentShader).toContain('lawn=texture2D(map,grassUV).rgb');
    expect(p.fragmentShader).toMatch(/normalMap,\s*grassUV/);
    expect(p.fragmentShader).toMatch(/roughnessMap,\s*grassUV/);
    expect(t.fragmentShader).toContain('soil = texture2D(map, grassUV).rgb');
  } finally {park.dispose();terrain.dispose();}
});
