// @vitest-environment node
import {expect,it} from 'vitest';
import type {Mesh,BufferGeometry,MeshStandardMaterial} from 'three';
import {NativeLandmarkLayer} from './NativeLandmarkLayer';
import type {NativeLandmark} from './nativeLocations.mjs';

const statue = {id:'skanderbeg',x:-20.9,z:-30.06,yaw:-Math.PI/2,groundY:.12} as NativeLandmark;
const mosque = {id:'mosque',x:0,z:0,yaw:0,groundY:0} as NativeLandmark;
const mesh = (layer:NativeLandmarkLayer,name:string) =>
  layer.group.getObjectByName(name) as Mesh<BufferGeometry,MeshStandardMaterial>;

it('only changes Tirana 27 statue finish when opted in, without moving or retessellating it',()=>{
  const stock=new NativeLandmarkLayer([statue,mosque]);
  const off=new NativeLandmarkLayer([statue,mosque],{pyramidConcrete:true,skanderbegFinish:false});
  const revised=new NativeLandmarkLayer([statue,mosque],{skanderbegFinish:true});
  try{
    const bronze='skanderbeg:near:bronze', pale='skanderbeg:near:pale';
    expect(mesh(stock,bronze).material.roughness).toBe(.48);
    expect(mesh(off,bronze).geometry.getAttribute('color').array).toEqual(mesh(stock,bronze).geometry.getAttribute('color').array);
    expect(mesh(revised,bronze).material.roughness).toBe(.64);
    expect(mesh(revised,bronze).geometry.getAttribute('color').array).not.toEqual(mesh(stock,bronze).geometry.getAttribute('color').array);
    expect(mesh(off,pale).geometry.getAttribute('normal').array).toEqual(mesh(stock,pale).geometry.getAttribute('normal').array);
    expect(mesh(revised,pale).geometry.getAttribute('normal').array).not.toEqual(mesh(stock,pale).geometry.getAttribute('normal').array);
    expect(revised.lods[0].position.toArray()).toEqual(stock.lods[0].position.toArray());
    expect(revised.lods[0].rotation.toArray()).toEqual(stock.lods[0].rotation.toArray());
    for(const [i,lod] of stock.lods.entries())for(const level of lod.levels)for(const m of level.object.children){
      const before=mesh(stock,m.name),after=mesh(revised,m.name);
      expect(after.geometry.getAttribute('position').array).toEqual(before.geometry.getAttribute('position').array);
      expect(after.castShadow).toBe(before.castShadow);
      expect(after.receiveShadow).toBe(before.receiveShadow);
      if(i===1){
        expect(after.geometry.getAttribute('normal').array).toEqual(before.geometry.getAttribute('normal').array);
        expect(after.material.color.getHex()).toBe(before.material.color.getHex());
        expect(after.material.roughness).toBe(before.material.roughness);
      }
    }
    expect(mesh(revised,'skanderbeg:far:pale').geometry.getAttribute('normal').array)
      .toEqual(mesh(stock,'skanderbeg:far:pale').geometry.getAttribute('normal').array);
  }finally{ stock.dispose(); off.dispose(); revised.dispose(); }
});
