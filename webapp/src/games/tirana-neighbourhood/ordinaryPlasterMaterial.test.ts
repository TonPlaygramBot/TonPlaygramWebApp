import {describe,it,expect,vi} from 'vitest';
import * as T from 'three';
import {CITY_FACADE_ATLAS,CITY_FACADE_RESPONSE,installFacadePhotomaterials,ordinaryPlasterWeatherBits} from './facadePhotomaterials';

describe('ordinary plaster material',()=>{
 it('encodes stable clean/aged variants without changing class or articulation bits',()=>{
  const values=Array.from({length:1000},(_,i)=>ordinaryPlasterWeatherBits(`ordinary-${i}`));
  expect(new Set(values)).toEqual(new Set([128,192]));
  expect(values.filter(v=>v===192).length).toBeGreaterThan(250);
  expect(values.filter(v=>v===192).length).toBeLessThan(350);
  values.forEach((v,i)=>{
   expect(ordinaryPlasterWeatherBits(`ordinary-${i}`)).toBe(v);
   [0,16,32,48].forEach(art=>{const packed=6+v+art;expect(packed).toBeLessThan(256);expect(packed%16).toBe(6);expect(Math.floor(packed/16)%4).toBe(art/16);});
  });
 });
 it('preserves injection contract and disposes both existing maps without requesting the optional pair',async()=>{
  const mat=new T.MeshStandardMaterial();const color=new T.Texture(),response=new T.Texture();
  const d1=vi.fn(),d2=vi.fn();color.addEventListener('dispose',d1);response.addEventListener('dispose',d2);
  const load=vi.fn(async()=>color),loadResponse=vi.fn(async()=>response);
  const result=installFacadePhotomaterials(mat,load,true,loadResponse,true);
  expect(await Promise.all([result.ready,result.readyResponse,result.readyPlaster])).toEqual([true,true,false]);
  expect(load).toHaveBeenCalledExactlyOnceWith(CITY_FACADE_ATLAS);expect(loadResponse).toHaveBeenCalledExactlyOnceWith(CITY_FACADE_RESPONSE);
  result.dispose();result.dispose();expect(d1).toHaveBeenCalledTimes(1);expect(d2).toHaveBeenCalledTimes(1);mat.dispose();
 });
});
