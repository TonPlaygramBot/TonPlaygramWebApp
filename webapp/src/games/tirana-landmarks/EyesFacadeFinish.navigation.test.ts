// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {NativeLandmarkLayer} from './NativeLandmarkLayer';
import type {NativeLandmark} from './nativeLocations.mjs';

const eyes = {id:'eyes', x:-269.17, z:-126.9, yaw:0, groundY:0} as NativeLandmark;
const mosque = {id:'mosque',x:0,z:0,yaw:0,groundY:0} as NativeLandmark;
const mesh = (layer:NativeLandmarkLayer,name:string) =>
  layer.group.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;

it('reuses both Eyes LOD meshes exactly and keeps other landmarks and stock callers intact',()=>{
  const stock = new NativeLandmarkLayer([eyes,mosque]);
  const tuned = new NativeLandmarkLayer([eyes,mosque],{eyesFacade:true});
  try {
    expect(tuned.lods[0].position.toArray()).toEqual(stock.lods[0].position.toArray());
    expect(tuned.lods[0].rotation.toArray()).toEqual(stock.lods[0].rotation.toArray());
    expect(tuned.lods[0].levels.map(l=>[l.distance,l.hysteresis,l.object.children.length]))
      .toEqual(stock.lods[0].levels.map(l=>[l.distance,l.hysteresis,l.object.children.length]));
    for(const level of stock.lods[0].levels) for(const object of level.object.children) {
      const before = mesh(stock,object.name), after = mesh(tuned,object.name);
      for(const attr of ['position','normal']) expect(after.geometry.getAttribute(attr).array)
        .toEqual(before.geometry.getAttribute(attr).array);
      expect(after.geometry.index).toEqual(before.geometry.index);
      expect(after.castShadow).toBe(before.castShadow);
      expect(after.receiveShadow).toBe(before.receiveShadow);
      expect(after.material.name).toMatch(/^Tirana:Eyes:/);
      expect(before.material.name).toBe('');
      expect(after.material.map).toBeNull();
    }
    for(const level of stock.lods[1].levels) for(const object of level.object.children) {
      const before = mesh(stock,object.name), after = mesh(tuned,object.name);
      expect(after.material.name).toBe(before.material.name);
      expect(after.material.color.getHex()).toBe(before.material.color.getHex());
      expect(after.material.customProgramCacheKey()).toBe(before.material.customProgramCacheKey());
    }
  } finally { stock.dispose(); tuned.dispose(); }
});

it('retains the same sky program during weather updates and disposes each shared LOD material once',()=>{
  const tuned = new NativeLandmarkLayer([eyes],{eyesFacade:true});
  try {
    const glass = mesh(tuned,'eyes:near:glass').material, trim = mesh(tuned,'eyes:near:gold').material;
    expect(glass).toBe(mesh(tuned,'eyes:far:glass').material);
    expect(glass.customProgramCacheKey()).not.toBe(trim.customProgramCacheKey());
    const key = glass.customProgramCacheKey();
    tuned.setEyesFacadeSkyLight(0,.8);
    expect(glass.userData.eyesSky.value.toArray()).toEqual([0,.8]);
    expect(trim.userData.eyesSky.value.toArray()).toEqual([0,.8]);
    tuned.setEyesFacadeSkyLight(1.1,-.5);
    expect(glass.userData.eyesSky.value.toArray()).toEqual([1,0]);
    expect(glass.customProgramCacheKey()).toBe(key);
    const release = vi.fn();
    glass.addEventListener('dispose',release);
    tuned.dispose(); tuned.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  } finally { tuned.dispose(); }
});
