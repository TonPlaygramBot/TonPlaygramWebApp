// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {NativeLandmarkLayer} from './NativeLandmarkLayer';
import type {NativeLandmark} from './nativeLocations.mjs';

const site={id:'pyramid',x:168,z:423,yaw:.19,groundY:0} as NativeLandmark;
const pale=(layer:NativeLandmarkLayer,lod:'near'|'far') =>
  layer.group.getObjectByName(`pyramid:${lod}:pale`) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;

it('Tirana 27 opt-in applies a metric aggregate finish without changing the mapped Pyramid geometry or far material',()=>{
  const baseline=new NativeLandmarkLayer([site]), candidate=new NativeLandmarkLayer([site],{pyramidConcrete:true});
  try{
    expect(candidate.lods[0].position.toArray()).toEqual(baseline.lods[0].position.toArray());
    expect(candidate.lods[0].rotation.y).toBe(baseline.lods[0].rotation.y);
    expect(candidate.lods[0].levels.map(l=>l.object.children.length)).toEqual(baseline.lods[0].levels.map(l=>l.object.children.length));
    for(const lod of ['near','far'] as const){
      for(const attr of ['position','normal']){
        expect(pale(candidate,lod).geometry.getAttribute(attr).array)
          .toEqual(pale(baseline,lod).geometry.getAttribute(attr).array);
      }
    }
    const mesh=pale(candidate,'near');
    const uv=mesh.geometry.getAttribute('uv');
    expect(uv.count).toBe(mesh.geometry.getAttribute('position').count);
    expect(uv.array.every(Number.isFinite)).toBeTruthy();
    expect(mesh.material.map).toBe(mesh.material.bumpMap);
    expect(mesh.material.map?.colorSpace).toBe(T.SRGBColorSpace);
    expect(pale(candidate,'far').material.color.getHex()).toBe(pale(baseline,'far').material.color.getHex());
    expect(pale(candidate,'far').material.map).toBeNull();
    expect(pale(baseline,'near').material.map).toBeNull();
    const heroGlass=candidate.group.getObjectByName('pyramid:near:glass') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const standardGlass=baseline.group.getObjectByName('pyramid:near:glass') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    expect(heroGlass.material.customProgramCacheKey()).toBe('tirana-pyramid-glazing-sky-v1');
    expect(standardGlass.material.userData.pyramidSkyGain).toBeUndefined();
    candidate.setPyramidSkyLight(0);
    expect(heroGlass.material.userData.pyramidSkyGain.value).toBeLessThan(.01);
    candidate.setPyramidSkyLight(1);
    expect(heroGlass.material.userData.pyramidSkyGain.value).toBe(.16);
    const release=vi.fn();mesh.material.map!.addEventListener('dispose',release);
    candidate.dispose();candidate.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  }finally{baseline.dispose();candidate.dispose();}
});
