// @vitest-environment node
import {test,expect} from 'vitest';
import * as T from 'three';
import {WORLD} from './shared/centralWorld.mjs';
import {bllokuCubeCladding} from './bllokuCubeCladding';

const mapped=WORLD.buildings.find(b=>b.id==='1107576203')!;

test('only the archived Rainbow Center gets one unchanged-footprint upper shell overlay',()=>{
  const points=JSON.stringify(mapped.p),h=mapped.h;
  const mesh=bllokuCubeCladding(mapped)!;
  expect(mesh).toBeInstanceOf(T.Mesh);
  expect(JSON.stringify(mapped.p)).toBe(points);
  expect(mapped.h).toBe(h);
  expect(mesh.material.map).toBeNull();
  expect(mesh.castShadow).toBe(false);
  expect(mesh.receiveShadow).toBe(true);
  const {position,normal,cubePanel}=mesh.geometry.attributes;
  expect(mesh.geometry.index?.count).toBeLessThanOrEqual(30);
  expect([...position.array,...normal.array,...cubePanel.array].every(Number.isFinite)).toBe(true);
  for(let i=0;i<position.count;i++){
    expect(position.getY(i)).toBeGreaterThan(5.2);
    expect(position.getY(i)).toBeLessThan(h);
  }
  const index=mesh.geometry.index!.array;
  const xyz=(i:number)=>new T.Vector3().fromBufferAttribute(position,i);
  for(let i=0;i<index.length;i+=3){
    const p=xyz(index[i]),q=xyz(index[i+1]),r=xyz(index[i+2]);
    expect(q.sub(p).cross(r.sub(p)).dot(new T.Vector3().fromBufferAttribute(normal,index[i]))).toBeGreaterThan(0);
  }
  mesh.geometry.dispose();mesh.material.dispose();
});
test('other buildings and stale/moved maps fall back to the original shell',()=>{
 expect(bllokuCubeCladding({...mapped,id:'1174006983'})).toBeUndefined();
 expect(bllokuCubeCladding({...mapped,p:mapped.p.map(([x,z])=>[x+1,z])})).toBeUndefined();
 expect(bllokuCubeCladding({...mapped,h:34})).toBeUndefined();
});

test('standard shader keeps the folded screen and recessed glass in the same material',()=>{
 const mesh=bllokuCubeCladding(mapped)!;
 const material=mesh.material;
 const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}};
 material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
 const f=shader.fragmentShader;
 expect(material.customProgramCacheKey()).toBe('tirana-blloku-cube-cladding-v2');
 expect(material.roughness).toBe(.58);expect(material.metalness).toBe(.16);
 expect(material.transparent).toBe(false);
 expect(material.map).toBeNull();expect(material.roughnessMap).toBeNull();expect(material.metalnessMap).toBeNull();
 const ordered=['float underFold=', 'float cubeSurfaceWeight=', '#include <roughnessmap_fragment>', 'roughnessFactor=mix(', '#include <metalnessmap_fragment>', 'metalnessFactor=mix(', '#include <normal_fragment_maps>', 'inversesqrt(basis)*detail*(1.-underFold)'];
 let last=-1;
 for(const token of ordered){const i=f.indexOf(token);expect(i).toBeGreaterThan(last);last=i;}
 expect(f).toContain('float cubeSurfaceWeight=detail*(1.-clear);');
 expect(f).toContain('diffuseColor.rgb=mix(vec3(.36,.32,.25),metal,detail);');
 expect(f).not.toContain('sampler2D cube');
 mesh.geometry.dispose();material.dispose();
});
