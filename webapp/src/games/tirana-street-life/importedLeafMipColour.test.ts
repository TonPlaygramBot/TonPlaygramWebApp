import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {ImportedTreeLayer,preserveImportedLeafMipColour} from './ImportedTreeLayer';
import {softenCanopySun} from './leafCardShape';
import {CanopyBreeze} from './CanopyBreeze';

function sourceMaterial(name='island_tree_02_leaves'){
 const map=new T.DataTexture(new Uint8Array(16),2,2);
 const material=new T.MeshStandardMaterial({map,alphaTest:.45,side:T.DoubleSide});
 material.name=name;return {map,material};
}
function compile(material:T.Material){
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader} as Parameters<T.Material['onBeforeCompile']>[0];
 material.onBeforeCompile(shader,{} as T.WebGLRenderer);return shader;
}
it('mends only minified colour while retaining the original alpha and sampled map',()=>{
 const {map,material}=sourceMaterial();const base=compile(material);
 const before=material.customProgramCacheKey();
 preserveImportedLeafMipColour(material);
 const candidate=compile(material);
 expect(candidate.vertexShader).toBe(base.vertexShader);
 expect(candidate.fragmentShader).toContain('sampledDiffuseColor.rgb*=mix(1.,1./max(.45,sampledDiffuseColor.a),leafRecovery)');
 expect(candidate.fragmentShader).toContain('#include <alphatest_fragment>');
 expect(candidate.fragmentShader).toContain('#include <normal_fragment_maps>');
 expect(candidate.fragmentShader.match(/texture2D\( map, vMapUv \)/g)).toHaveLength(1);
 expect(candidate.fragmentShader).not.toContain('sampledDiffuseColor.a*=');
 expect(candidate.uniforms).toEqual(base.uniforms);
 expect(material.alphaTest).toBe(.45);
 expect(material.map).toBe(map);
 expect(material.customProgramCacheKey()).not.toBe(before);
 material.dispose();map.dispose();
});
it('retains exact wind/depth hooks when transmitted-light material is enabled',()=>{
 const a=sourceMaterial(),b=sourceMaterial();
 preserveImportedLeafMipColour(b.material);
 const g=new T.BoxGeometry(1,2,1),ma=new T.InstancedMesh(g,a.material,1),mb=new T.InstancedMesh(g,b.material,1);
 const fa=new CanopyBreeze(),fb=new CanopyBreeze();
 for(const m of [a.material,b.material])softenCanopySun(m);
 fa.bind(ma);fb.bind(mb);
 fa.update(0,true,{x:0,z:0});fb.update(0,true,{x:0,z:0});
 const sa=compile(a.material),sb=compile(b.material);
 expect(sb.vertexShader).toBe(sa.vertexShader);
 expect(mb.customDepthMaterial!.customProgramCacheKey()).toBe(ma.customDepthMaterial!.customProgramCacheKey());
 expect(sb.fragmentShader).toContain('transmitted = max(0.,-dot(geometryNormal,directLight.direction))');
 fa.dispose();fb.dispose();ma.dispose();mb.dispose();g.dispose();a.material.dispose();b.material.dispose();a.map.dispose();b.map.dispose();
});
it('applies the photographic asset correction only to the existing broadleaf material name',async()=>{
 const root=new T.Group(),photographic=sourceMaterial(),unrelated=sourceMaterial('Tree_Leaves');
 root.add(new T.Mesh(new T.BoxGeometry(1,2,1),photographic.material),
          new T.Mesh(new T.BoxGeometry(1,2,1),photographic.material),
          new T.Mesh(new T.BoxGeometry(1,2,1),unrelated.material));
 const layer=new ImportedTreeLayer(async()=>root);
 try{
  layer.request();
  await vi.waitFor(()=>expect(layer.ready).toBe(true));
  expect(photographic.material.customProgramCacheKey().match(/:tirana-imported-leaf-mip-v1/g)).toHaveLength(1);
  expect(compile(photographic.material).fragmentShader.match(/float leafRecovery=/g)).toHaveLength(1);
  layer.request(); // already ready: no rewrapping on a subsequent request
  expect(photographic.material.customProgramCacheKey().match(/:tirana-imported-leaf-mip-v1/g)).toHaveLength(1);
  expect(unrelated.material.customProgramCacheKey()).not.toContain('tirana-imported-leaf-mip-v1');
  expect(photographic.material.alphaTest).toBe(.45);
  expect(unrelated.material.alphaTest).toBe(.45);
 }finally{layer.dispose();}
});
