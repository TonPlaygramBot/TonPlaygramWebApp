// @vitest-environment node
import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {shopPlanterGeometry} from './outdoorCafeGeometry';
import {shopPlanterMaterial,smoothShopPlanterFoliage} from './shopPlanterFinish';
import {ShopPavingLayer} from './ShopPavingLayer';
import {SHOP_PLANTERS} from './shopPavingData.mjs';

it('preserves every original planter position, normal and colour byte; finish data is three bytes per vertex',()=>{
 const g=shopPlanterGeometry();
 // Exact original 9bbdb59 source buffers under the locked Three 0.164.1.
 const baseline={
  position:'7f2a419fa7c65f6db8cd8f4ab0f24f1e803fa9609a8532d21bcb27c1da242050',
  color:'dadecfc8311009cfc8f5b28f23f228b439e64e82d1a2663fcdb9bfd38ef9022a',
  normal:'7fe76f04c07b1c8ed6f11cd41b577811cd0fb6ede4ed3d482efe944c88e440f6'
 };
 try{
  expect(g.attributes.position.count).toBe(1452);
  for(const [name,hash] of Object.entries(baseline)){
   const a=g.attributes[name].array;
   expect(createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex')).toBe(hash);
  }
  const f=g.attributes.planterFinish;
  expect(f.array).toBeInstanceOf(Uint8Array);
  expect(f.array.byteLength).toBe(4356);
  const codes=new Set<number>();
  for(let i=0;i<f.count;i+=3){
   const code=f.getX(i);codes.add(code);
   expect(f.getX(i+1)).toBe(code);expect(f.getX(i+2)).toBe(code);
   for(let j=i;j<i+3;j++){
    if(code===4){expect(f.getY(j)).toBeGreaterThanOrEqual(0);expect(f.getY(j)).toBeLessThanOrEqual(255);expect(f.getZ(j)).toBeGreaterThanOrEqual(0);expect(f.getZ(j)).toBeLessThanOrEqual(255);}
    else{expect(f.getY(j)).toBe(0);expect(f.getZ(j)).toBe(0);}
   }
  }
  expect([...codes].sort()).toEqual([1,2,3,4,5,6]);
  // 44 individual leaves, two quads each, with a full root-to-tip range.
  const uv=Array.from({length:f.count},(_,i)=>[f.getX(i),f.getY(i),f.getZ(i)]).filter(v=>v[0]===4);
  expect(uv).toHaveLength(44*12);
  for(let i=0;i<uv.length;i+=12){
   const leaf=uv.slice(i,i+12);
   expect(Math.min(...leaf.map(p=>p[2]))).toBe(0);expect(Math.max(...leaf.map(p=>p[2]))).toBe(255);
   expect(Math.min(...leaf.map(p=>p[1]))).toBe(0);expect(Math.max(...leaf.map(p=>p[1]))).toBe(255);
  }
 }finally{g.dispose();}
});

it('smooths only each existing leaf and flower face while retaining its original silhouette and facing',()=>{
 const geometry=shopPlanterGeometry(),before=geometry.clone();
 try{
  smoothShopPlanterFoliage(geometry);
  expect(geometry.attributes.position.array).toEqual(before.attributes.position.array);
  expect(geometry.attributes.color.array).toEqual(before.attributes.color.array);
  const a=new T.Vector3(),b=new T.Vector3();
  let changed=0;
  for(let i=0;i<geometry.attributes.normal.count;i++){
   a.fromBufferAttribute(before.attributes.normal,i);b.fromBufferAttribute(geometry.attributes.normal,i);
   const code=geometry.attributes.planterFinish.getX(i);
   if(code!==4&&code!==6){expect(b.toArray()).toEqual(a.toArray());continue;}
   expect(b.length()).toBeCloseTo(1,5);expect(b.dot(a)).toBeGreaterThan(.149);
   if(a.distanceTo(b)>.001)changed++;
  }
  expect(changed).toBeGreaterThan(200);
 }finally{geometry.dispose();before.dispose();}
});

it('uses physically distinct clay/soil/green/petal roughness with derivative-faded clay scan and one owned texture resource',()=>{
 const m=shopPlanterMaterial();
 const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <lights_physical_pars_fragment>'};
 try{
  m.onBeforeCompile(shader as any,{} as any);
  expect(shader.vertexShader).toContain('attribute vec3 planterFinish');
  expect(shader.fragmentShader).toContain('fwidth(leaf.x)');
  expect(shader.fragmentShader).toContain('roughnessFactor=.98');
  expect(shader.fragmentShader).toContain('roughnessFactor=.55');
  expect(shader.fragmentShader).toContain('transmitted*directLight.color*planterLambert');
  expect(shader.fragmentShader).toContain('smoothstep(.0019,.007,px)');
  const sampling=/texture2D\(|texture\(|textureGrad\(/g;
  expect(shader.fragmentShader.match(sampling)?.length??0).toBe((T.ShaderChunk.lights_physical_pars_fragment.match(sampling)?.length??0)+1);
  const tex=(shader.uniforms as any).shopClayScan.value as T.DataTexture;
  expect(tex.image.width).toBe(128);expect(tex.image.height).toBe(64);
  expect(shader.fragmentShader).toContain('textureGrad(shopClayScan,clayUv,dx,dy)');
  expect(m.map).toBeNull();expect(m.normalMap).toBeNull();expect(m.side).toBe(T.DoubleSide);
 }finally{m.dispose();}
});

it('keeps the original shared mapped planter instancing and mobile battery budget',()=>{
 const layer=new ShopPavingLayer();
 const pots=layer.mesh.children.find(o=>o.name==='Tirana · Entrance planters') as T.InstancedMesh;
 const matrix=new T.Matrix4(), seen=new Set<string>();
 try{
  for(const battery of [false,true])for(const [x,z] of SHOP_PLANTERS){
   layer.update({x,z},battery);
   expect(pots.count).toBeLessThanOrEqual(battery?8:24);
   for(let i=0;i<pots.count;i++){pots.getMatrixAt(i,matrix);seen.add(matrix.elements[12]+','+matrix.elements[14]);}
  }
  expect(seen.size).toBe(SHOP_PLANTERS.length);
  expect(pots.geometry.attributes.position.count).toBe(1452);
  expect((pots.material as T.Material).customProgramCacheKey()).toBe('tirana-shop-planter-finish-v2');
 }finally{layer.dispose();}
});
