// @vitest-environment node
import * as T from 'three';
import {expect,test,vi} from 'vitest';
import {CanopyBreeze} from './CanopyBreeze';
import {lightLeafCards,softenCanopySun} from './leafCardShape';
import {ImportedTreeLayer} from './ImportedTreeLayer';

function compile(material:T.Material){
 const lib=material instanceof T.MeshDepthMaterial?T.ShaderLib.depth:T.ShaderLib.standard;
 const shader={...lib,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
 material.onBeforeCompile(shader,{} as T.WebGLRenderer);
 return shader;
}

test('generated crowns share a breeze and shadow deformation without touching instance buffers',()=>{
 const material=new T.MeshStandardMaterial({alphaTest:.24,side:T.DoubleSide});
 lightLeafCards(material);softenCanopySun(material);
 const geo=new T.PlaneGeometry(),spray=new T.MeshStandardMaterial();
 const a=new T.InstancedMesh(geo,material,1),b=new T.InstancedMesh(geo,material,3);
 const breeze=new CanopyBreeze(),release=vi.fn();
 try {
  breeze.paint(spray);breeze.bind(a);breeze.bind(b);
  expect(b.customDepthMaterial).toBe(a.customDepthMaterial);
  const depth=a.customDepthMaterial!;
  depth.addEventListener('dispose',release);
  const visible=compile(material),shadow=compile(depth),extra=compile(spray);
  const wind=visible.uniforms.canopyWind;
  expect(shadow.uniforms.canopyWind).toBe(wind);
  expect(extra.uniforms.canopyWind).toBe(wind);
  expect(shadow.uniforms.canopyScale).toBe(visible.uniforms.canopyScale);
  for(const shader of [visible,shadow,extra]){
   expect(shader.vertexShader.match(/vec2 cycle =/g)).toHaveLength(1);
   expect(shader.vertexShader).toContain('#include <project_vertex>');
  }
  expect(visible.fragmentShader).toContain('normal *= faceDirection;');
  expect(visible.fragmentShader).toContain('transmitted * directLight.color');
  expect(material.alphaTest).toBe(.24);
  const version=a.instanceMatrix.version;
  breeze.update(.5,false,{x:56,z:-7});
  expect(wind.value.toArray()).toEqual([.5,1,56,-7]);
  expect(a.instanceMatrix.version).toBe(version);
 }finally{breeze.dispose();breeze.dispose();a.dispose();b.dispose();geo.dispose();material.dispose();spray.dispose();}
 expect(release).toHaveBeenCalledTimes(1);
});

test('animation clock follows simulated seconds and a changing reduced-motion preference',()=>{
 const media={matches:false};
 vi.stubGlobal('matchMedia',()=>media);
 const breeze=new CanopyBreeze(),material=new T.MeshStandardMaterial();
 try{
  breeze.paint(material);
  const wind=compile(material).uniforms.canopyWind.value as T.Vector4;
  const sample=(seconds:number,battery=false)=>{
   breeze.update(seconds,battery,{x:10,z:5});
   return wind.toArray();
  };
  const t=sample(.25);
  expect(sample(.25)).toEqual(t);
  expect(sample(100.25)).toEqual(t);
  expect(sample(1.25)).not.toEqual(t);
  media.matches=true;
  expect(sample(1)).toEqual([0,0,10,5]);
  expect(sample(1)).toEqual(sample(3));
  media.matches=false;
  expect(sample(1,true)).toEqual([0,0,10,5]);
  expect(sample(NaN)).toEqual([0,0,10,5]);
  expect(sample(.25)).toEqual(t);
 }finally{vi.unstubAllGlobals();breeze.dispose();material.dispose();}
});

test('glTF leaf shader accounts for the model dimensions and skips the wood',async()=>{
 const leaf=new T.MeshStandardMaterial({name:'island_tree_02_leaves'});
 const trunk=new T.MeshStandardMaterial({name:'island_tree_02'});
 const source=new T.Group().add(new T.Mesh(new T.PlaneGeometry(4,2).translate(0,3,0),leaf),
  new T.Mesh(new T.CylinderGeometry(.1,.2,2).translate(0,1,0),trunk));
 const breeze=new CanopyBreeze();
 const layer=new ImportedTreeLayer(async()=>source,undefined,undefined,undefined,true,breeze);
 try{
  layer.request();await new Promise(resolve=>setTimeout(resolve,0));
  expect(layer.ready).toBe(true);
  expect(compile(leaf).uniforms.canopyScale.value.toArray()).toEqual([.25,.25]);
  expect(compile(trunk).uniforms.canopyWind).toBeUndefined();
  const [crown,wood]=layer.group.children as T.InstancedMesh[];
  expect(crown.customDepthMaterial).toBeInstanceOf(T.MeshDepthMaterial);
  expect(wood.customDepthMaterial).toBeUndefined();
 }finally{layer.dispose();breeze.dispose();}
});

test.each([false,true])('the near leaf rim follows shadowed sun and alpha, with existing transmission %s',transmission=>{
 const breeze=new CanopyBreeze(),map=new T.Texture(),geo=new T.PlaneGeometry();
 const leaves=new T.MeshStandardMaterial({map,alphaTest:.27,side:T.DoubleSide});
 const solid=new T.MeshStandardMaterial({map});
 const batch=new T.InstancedMesh(geo,leaves,1);
 try {
  lightLeafCards(leaves);
  if(transmission)softenCanopySun(leaves);
  breeze.bind(batch);
  breeze.paint(solid);
  const key=leaves.customProgramCacheKey(),day=compile(leaves);
  const fragment=day.fragmentShader;
  expect(fragment).toMatch(/getDirectionalLightInfo\([\s\S]*getShadow\([\s\S]*RE_Direct\([\s\S]*leafBack = max\(0\., -dot\(directLight.direction, geometryViewDir\)\)/);
  expect(fragment).toContain('1. - diffuseColor.a');
  expect(fragment.match(/leafRim \* directLight.color/g)).toHaveLength(1);
  expect(fragment).toContain('BRDF_Lambert(material.diffuseColor) * vec3(1.2, .76, .24)');
  expect(fragment.includes('transmitted * directLight.color')).toBe(transmission);
  expect(compile(solid).fragmentShader).not.toContain('leafRim');
  expect(compile(batch.customDepthMaterial!).fragmentShader).not.toContain('leafRim');
  expect(leaves.alphaTest).toBe(.27);
  expect(leaves.transparent).toBe(false);
  expect(leaves.depthWrite).toBe(true);
  expect(leaves.map).toBe(map);
  const version=leaves.version;
  breeze.update(10,true,{x:0,z:0});
  const lite=compile(leaves);
  expect(lite.fragmentShader).not.toContain('leafRim');
  expect(lite.fragmentShader).toContain('#include <lights_fragment_begin>');
  expect(lite.fragmentShader.includes('transmitted * directLight.color')).toBe(transmission);
  expect(Object.keys(day.uniforms)).toEqual(Object.keys(lite.uniforms));
  expect(leaves.customProgramCacheKey()).not.toBe(key);
  breeze.update(11,true,{x:0,z:0});
  expect(leaves.version).toBe(version+1);
  breeze.update(12,false,{x:0,z:0});
  expect(leaves.customProgramCacheKey()).toBe(key);
  expect(compile(leaves).fragmentShader).toBe(fragment);
 } finally {
  breeze.dispose();leaves.dispose();solid.dispose();batch.dispose();geo.dispose();map.dispose();
 }
});
