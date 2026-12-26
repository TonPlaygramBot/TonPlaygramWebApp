// @vitest-environment node
import {expect,it,vi,afterEach} from 'vitest';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {shopPlanterGeometry} from './outdoorCafeGeometry';
import {shopPlanterMaterial} from './shopPlanterFinish';
import {ShopPlanterFlowers} from './ShopPlanterFlowers';
const flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
afterEach(()=>vi.restoreAllMocks());

it('keeps original clay, soil and lip buffers (canonical zero signs), without generating foliage',()=>{
 const g=shopPlanterGeometry();try{
  expect(g.attributes.position.count).toBe(612);
  for(const [key,hash]of Object.entries({position:'7a581c9d495a1fa29d18ea341c67ccde278a55fa9dbd8d0d850e9dfb7142e75c',normal:'46462dd812a51f81c9a950562134b6673be9fb60dc886c81d46d4f021b9ccc4c',color:'fa900101dd9d27397cdfacd0892e591b2d0879d16ee05e70794d47820736ca24',planterFinish:'826c12cad79dde00a128c5f0837c4ea2812b4b980e914298c99c480cdae955a0'})){
   const a=g.attributes[key].array;
   // The original pot-only QA receipt used JSON, which canonicalizes -0.
   const bytes=key==='normal'?Float32Array.from(a,v=>v===0?0:v):a;
   expect(createHash('sha256').update(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength)).digest('hex')).toBe(hash);
  }
  const f=g.attributes.planterFinish;expect(f.array).toBeInstanceOf(Uint8Array);expect(new Set(Array.from({length:f.count},(_,i)=>f.getX(i)))).toEqual(new Set([1,2,3]));
 }finally{g.dispose();}
});
it('keeps the existing approved clay texture and physically distinct soil finish; disposes the scan exactly once',()=>{
 const m=shopPlanterMaterial(),shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>'};m.onBeforeCompile(shader as any,{} as any);
 const tex=(shader.uniforms as any).shopClayScan.value as T.DataTexture,dispose=vi.spyOn(tex,'dispose');
 expect(shader.vertexShader).toContain('attribute vec3 planterFinish');expect(shader.fragmentShader).toContain('roughnessFactor=.98');expect(shader.fragmentShader).toContain('smoothstep(.0019,.007,px)');expect(shader.fragmentShader).toContain('textureGrad(shopClayScan,clayUv,dx,dy)');expect(tex.image.width).toBe(128);expect(tex.image.height).toBe(64);expect(shader.fragmentShader).not.toContain('fwidth(leaf.x)');m.dispose();m.dispose();expect(dispose).toHaveBeenCalledTimes(1);
});
function fixture(){const parent=new T.Group();const pots=new T.InstancedMesh(shopPlanterGeometry(),shopPlanterMaterial(),24);pots.count=0;pots.visible=false;parent.add(pots);return {parent,pots};}
function source(valid=true){
 const scene=new T.Group(),g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,.335,0,.1,.4,0,0,.5,.1],3));g.setIndex(new T.BufferAttribute(new Uint16Array(valid?10620:3),1));
 const texture=()=>new T.Texture({width:512,height:512} as any),map=texture(),normalMap=texture(),roughnessMap=texture();const m=new T.MeshStandardMaterial({map,normalMap,roughnessMap,metalnessMap:roughnessMap,alphaTest:.5,side:T.DoubleSide});scene.add(new T.Mesh(g,m));
 return {scene,g,m,map,normalMap,roughnessMap};
}
function retire(s:ReturnType<typeof source>){return [s.g,s.m,s.map,s.normalMap,s.roughnessMap].map(o=>vi.spyOn(o,'dispose'));}
it('loads only once for visible High pots, follows identical matrices and capacity, then retires resources',async()=>{
 const {parent,pots}=fixture(),s=source(),retired=retire(s),load=vi.fn(async()=>s.scene),f=new ShopPlanterFlowers(parent,pots,load);
 f.sync(false);pots.visible=true;pots.count=8;f.sync(true);expect(load).not.toHaveBeenCalled();
 pots.count=24;const matrix=new T.Matrix4();for(let i=0;i<24;i++)pots.setMatrixAt(i,matrix.makeTranslation(i,.1,2));f.sync(false);f.sync(false);await flush();expect(load).toHaveBeenCalledTimes(1);
 const flower=parent.children[1] as T.InstancedMesh;expect(flower.count).toBe(24);expect(flower.visible).toBe(true);for(let i=0;i<24;i++){flower.getMatrixAt(i,matrix);expect(matrix.elements[12]).toBe(i);}expect(retired[0]).toHaveBeenCalledTimes(1);expect(retired[1]).not.toHaveBeenCalled();
 f.sync(true);expect(flower.visible).toBe(false);expect(flower.count).toBe(0);f.sync(false);expect(flower.count).toBe(24);expect(load).toHaveBeenCalledTimes(1);pots.visible=false;f.sync(false);expect(flower.count).toBe(0);const clone=vi.spyOn(flower.geometry,'dispose');f.dispose();f.dispose();f.sync(false);expect(clone).toHaveBeenCalledTimes(1);expect(flower.parent).toBeNull();for(const spy of retired)expect(spy).toHaveBeenCalledTimes(1);pots.geometry.dispose();(pots.material as T.Material).dispose();
});
it('keeps bare pot after rejected load and never retries per frame',async()=>{const {parent,pots}=fixture();pots.visible=true;pots.count=1;const load=vi.fn(async()=>{throw Error('offline');});const f=new ShopPlanterFlowers(parent,pots,load);f.sync(false);await flush();f.sync(false);expect(parent.children).toEqual([pots]);expect(load).toHaveBeenCalledTimes(1);f.dispose();pots.geometry.dispose();(pots.material as T.Material).dispose();});
it('releases a malformed source once and leaves bare pot',async()=>{const {parent,pots}=fixture(),s=source(false),retired=retire(s);pots.visible=true;pots.count=1;const f=new ShopPlanterFlowers(parent,pots,async()=>s.scene);f.sync(false);await flush();expect(parent.children).toEqual([pots]);f.dispose();for(const spy of retired)expect(spy).toHaveBeenCalledTimes(1);pots.geometry.dispose();(pots.material as T.Material).dispose();});
it('releases a late resolved source once after layer disposal, without attaching any flower',async()=>{const {parent,pots}=fixture(),s=source(),retired=retire(s);pots.visible=true;pots.count=1;let resolve!:(scene:T.Group)=>void;const f=new ShopPlanterFlowers(parent,pots,()=>new Promise<T.Group>(r=>{resolve=r;}));f.sync(false);f.dispose();resolve(s.scene);await flush();expect(parent.children).toEqual([pots]);for(const spy of retired)expect(spy).toHaveBeenCalledTimes(1);pots.geometry.dispose();(pots.material as T.Material).dispose();});
it('does not show an eventual source if battery mode was entered while loading',async()=>{const {parent,pots}=fixture(),s=source();pots.visible=true;pots.count=1;let resolve!:(scene:T.Group)=>void;const load=vi.fn(()=>new Promise<T.Group>(r=>{resolve=r;}));const f=new ShopPlanterFlowers(parent,pots,load);f.sync(false);f.sync(true);resolve(s.scene);await flush();const o=parent.children[1] as T.InstancedMesh;expect(o.visible).toBe(false);expect(o.count).toBe(0);f.sync(false);expect(o.count).toBe(1);expect(load).toHaveBeenCalledTimes(1);f.dispose();pots.geometry.dispose();(pots.material as T.Material).dispose();});
