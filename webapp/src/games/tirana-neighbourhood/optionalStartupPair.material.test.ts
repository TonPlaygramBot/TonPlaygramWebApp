// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {CITY_FACADE_ATLAS,CITY_FACADE_RESPONSE,ORDINARY_PLASTER_COLOR,ORDINARY_PLASTER_RESPONSE,installFacadePhotomaterials} from './facadePhotomaterials';

// The fallback pair is accepted only at its true dimensions, even when
// higher-detail packs are unavailable. This fixture makes no image requests.
const plasterMap=()=>new T.Texture(new Image(1024,512));
const deferred=()=>{let resolve!:(value:T.Texture<HTMLImageElement>)=>void;
 const promise=new Promise<T.Texture<HTMLImageElement>>(a=>{resolve=a;});return {promise,resolve};};
function uniforms(material:T.MeshStandardMaterial){
 const shader={uniforms:{},vertexShader:'#include <common>\n#include <uv_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};
 material.onBeforeCompile(shader as any,{} as any);return shader.uniforms as Record<string,{value:unknown}>;
}
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();});

it('actual material installer retains old readiness and rejects a late new map after startup timeout',async()=>{
 vi.useFakeTimers();const oldColor=new T.Texture<HTMLImageElement>(),oldResponse=new T.Texture<HTMLImageElement>(),color=plasterMap(),normal=plasterMap();
 const dColor=vi.fn(),dNormal=vi.fn();color.addEventListener('dispose',dColor);normal.addEventListener('dispose',dNormal);
 const late=deferred();
 vi.spyOn(T.TextureLoader.prototype,'loadAsync').mockImplementation(url=>{
  if(url===CITY_FACADE_ATLAS)return Promise.resolve(oldColor);
  if(url===CITY_FACADE_RESPONSE)return Promise.resolve(oldResponse);
  if(url===ORDINARY_PLASTER_COLOR)return Promise.resolve(color);
  if(url===ORDINARY_PLASTER_RESPONSE)return late.promise;
  throw Error('unexpected texture');
 });
 const mat=new T.MeshStandardMaterial(),result=installFacadePhotomaterials(mat,undefined,true,undefined,true),u=uniforms(mat);
 expect(await Promise.all([result.ready,result.readyResponse])).toEqual([true,true]);
 expect(u.cityOrdinaryPlasterReady.value).toBe(0);
 await vi.advanceTimersByTimeAsync(10_000);
 expect(await result.readyPlaster).toBe(false);
 expect(dColor).toHaveBeenCalledTimes(1);expect(u.cityOrdinaryPlasterReady.value).toBe(0);
 late.resolve(normal);await Promise.resolve();await Promise.resolve();
 expect(dNormal).toHaveBeenCalledTimes(1);expect(u.cityOrdinaryPlasterReady.value).toBe(0);
 result.dispose();mat.dispose();
 expect(dColor).toHaveBeenCalledTimes(1);expect(dNormal).toHaveBeenCalledTimes(1);
});

it('actual material installer commits a completed pair before gate readiness and disposes on exit',async()=>{
 vi.useFakeTimers();const oldColor=new T.Texture<HTMLImageElement>(),oldResponse=new T.Texture<HTMLImageElement>(),color=plasterMap(),normal=plasterMap();
 const dColor=vi.fn(),dNormal=vi.fn();color.addEventListener('dispose',dColor);normal.addEventListener('dispose',dNormal);
 const a=deferred(),b=deferred();
 vi.spyOn(T.TextureLoader.prototype,'loadAsync').mockImplementation(url=>{
  if(url===CITY_FACADE_ATLAS)return Promise.resolve(oldColor);
  if(url===CITY_FACADE_RESPONSE)return Promise.resolve(oldResponse);
  if(url===ORDINARY_PLASTER_COLOR)return a.promise;
  if(url===ORDINARY_PLASTER_RESPONSE)return b.promise;
  throw Error('unexpected texture');
 });
 const mat=new T.MeshStandardMaterial(),result=installFacadePhotomaterials(mat,undefined,true,undefined,true),u=uniforms(mat);
 expect(await Promise.all([result.ready,result.readyResponse])).toEqual([true,true]);
 a.resolve(color);await Promise.resolve();expect(u.cityOrdinaryPlasterReady.value).toBe(0);
 b.resolve(normal);expect(await result.readyPlaster).toBe(true);
 expect(u.cityOrdinaryPlasterReady.value).toBe(1);
 expect(u.cityOrdinaryPlasterColor.value).toBe(color);expect(u.cityOrdinaryPlasterResponse.value).toBe(normal);
 result.dispose();result.dispose();mat.dispose();
 expect(dColor).toHaveBeenCalledTimes(1);expect(dNormal).toHaveBeenCalledTimes(1);
 expect(u.cityOrdinaryPlasterReady.value).toBe(0);
});
