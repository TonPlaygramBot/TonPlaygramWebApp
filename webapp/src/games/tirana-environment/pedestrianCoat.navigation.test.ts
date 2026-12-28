import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {InfrastructureLayer} from './InfrastructureLayer';
import {EnvironmentMaterialRegistry} from './EnvironmentMaterialRegistry';

// Anonymous one-bay art fixture: no production placement or route data.
vi.mock('./pedestrianRailData.mjs',()=>({
 PEDESTRIAN_RAILS:[['anonymous','synthetic',-.5,0,.5,0,1]]
}));

it('keeps public furniture geometry and palette while compiling separate coat and collar responses',()=>{
 const layer=new InfrastructureLayer(false,(x,z)=>x!==0||z!==0);
 const scene=new T.Scene();scene.add(layer.group);
 const panels=layer.group.children.filter((o):o is T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>=>
  o instanceof T.InstancedMesh&&o.name.startsWith('OSM pedestrian railings '));
 const register=vi.fn(),registry=new EnvironmentMaterialRegistry(scene,register);
 try{
  expect(panels).toHaveLength(2);
  const near=panels.find(p=>p.name.endsWith('near'))!,far=panels.find(p=>p.name.endsWith('far'))!;
  const material=near.material;
  expect(far.material).toBe(material);
  expect(near.instanceMatrix.count).toBe(1);
  expect(far.instanceMatrix.count).toBe(1);
  // In addition to the original 148 triangles, the near panel has
  // 16 collar end caps and 8 chamfer triangles (pedestrianPanel.test.ts).
  expect(near.geometry.getAttribute('position').count/3).toBe(148+16+8);
  expect(far.geometry.getAttribute('position').count/3).toBe(60);
  for(const [mesh,expected] of [[near,2*12*3],[far,0]] as const){
   const color=mesh.geometry.getAttribute('color');
   let collars=0;
   for(let i=0;i<color.count;i++){
    const r=color.getX(i);
    if(r>=.32){collars++;expect(r).toBeGreaterThan(.53)}
    else expect(r).toBeLessThan(.13);
   }
   expect(collars).toBe(expected);
  }
  registry.update(0);registry.update(3);
  expect(registry.materials.has(material)).toBe(false);
  expect(register).not.toHaveBeenCalledWith(material);
  const shader={...T.ShaderLib.standard} as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.fragmentShader).toContain('roughnessFactor=mix(.67,.43,step(.32,vColor.r))');
  expect(shader.fragmentShader).toContain('metalnessFactor=mix(.09,.62,step(.32,vColor.r))');
  expect(material.customProgramCacheKey()).toBe('tirana-pedestrian-paint-zinc-v1');
  const dispose=vi.fn();material.addEventListener('dispose',dispose);
  layer.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
 }finally{registry.dispose();layer.dispose()}
});
