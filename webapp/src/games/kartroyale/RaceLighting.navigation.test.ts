// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {garageProbe,RaceSky,trackRaceSun,setShadowQuality} from './RaceLighting';
import {RacePresentation} from './RacePresentation';
import {createRacingRoadside} from './RacingRoadside';
import {makeTrack} from './simulation.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';

it('filters one small outdoor probe per weather, releases stale probes and restores the right sky',()=>{
  const scene=new T.Scene(),sky=new RaceSky();
  scene.fog=new T.FogExp2(0xffffff,.0017);
  const renderer={toneMapping:T.ACESFilmicToneMapping,toneMappingExposure:.96,
    extensions:{has:(name:string):boolean=>name==='EXT_color_buffer_float'}} as T.WebGLRenderer;
  const targets=Array.from({length:4},()=>new T.WebGLRenderTarget(1,1));
  const clean=targets.map(t=>vi.spyOn(t,'dispose'));
  let i=0;
  const bake=vi.spyOn(sky as any,'bake').mockImplementation(()=>targets[i++]);
  sky.enter(scene,renderer,'dry');
  const dry=scene.fog.color.clone();
  const u=sky.dome.material.uniforms;
  expect(scene.environment).toBe(targets[0].texture);
  expect(u.sunDirection.value.y).toBeGreaterThan(0);
  sky.update(4,false,false);
  sky.update(7,true,true);
  expect(u.time.value).toBe(4);
  expect(u.economy.value).toBe(true);
  sky.enter(scene,renderer,'dry');
  expect(bake).toHaveBeenCalledTimes(1);
  sky.enter(scene,renderer,'rain');
  expect(scene.fog.color.equals(dry)).toBe(false);
  expect(clean[0]).toHaveBeenCalledTimes(1);
  sky.enter(scene,renderer,'night');
  expect(u.night.value).toBe(1);
  expect(u.sunDirection.value.y).toBeLessThan(0);
  sky.reset(scene);
  expect(scene.environment).toBeNull();
  sky.restore(scene,renderer);
  expect(scene.environment).toBe(targets[3].texture);
  expect(u.night.value).toBe(1);
  const release=vi.spyOn(u.densityMap.value,'dispose');
  const garage=new T.Texture();
  scene.environment=garage;
  sky.dome.removeFromParent();
  sky.restore(scene,renderer);
  sky.dispose(scene);
  expect(release).toHaveBeenCalledTimes(1);
  expect(scene.environment).toBe(garage);
  expect(scene.children).toHaveLength(0);
  expect(bake).toHaveBeenCalledTimes(4);
  for(const spy of clean)expect(spy).toHaveBeenCalledTimes(1);
  garage.dispose();
});

it('skips unsupported and Performance probes, then restores just the active weather',()=>{
  const scene=new T.Scene(),sky=new RaceSky();
  let supported=false;
  const renderer={extensions:{has:(name:string)=>supported&&name==='EXT_color_buffer_half_float'}} as T.WebGLRenderer;
  const target=new T.WebGLRenderTarget(1,1);
  const bake=vi.spyOn(sky as any,'bake').mockReturnValue(target);
  const dispose=vi.spyOn(target,'dispose');
  expect(garageProbe(renderer)).toBeUndefined();
  sky.enter(scene,renderer,'dry');
  expect(scene.environment).toBeNull();
  expect(scene.children).toContain(sky.dome);
  supported=true;
  sky.enter(scene,renderer,'rain','performance');
  sky.enter(scene,renderer,'night','performance');
  sky.restore(scene,renderer);
  expect(bake).not.toHaveBeenCalled();
  expect(sky.dome.material.uniforms.night.value).toBe(1);
  sky.update(15,true,false);
  sky.setQuality(scene,renderer,'high');
  sky.setQuality(scene,renderer,'auto');
  expect(sky.dome.material.uniforms.time.value).toBe(15);
  expect(bake).toHaveBeenCalledOnce();
  expect(scene.environment).toBe(target.texture);
  sky.setQuality(scene,renderer,'performance');
  expect(scene.environment).toBeNull();
  expect(dispose).toHaveBeenCalledOnce();
  sky.dispose(scene);
  expect(dispose).toHaveBeenCalledOnce();
});

it('restores renderer state when filtering the garage fails',()=>{
  const surface=new T.WebGLRenderTarget(1,1);
  const renderer={extensions:{has:()=>true},xr:{enabled:true},autoClear:true,compile:vi.fn(),
    toneMapping:T.ACESFilmicToneMapping,getRenderTarget:()=>surface,
    getActiveCubeFace:()=>2,getActiveMipmapLevel:()=>1,setRenderTarget:vi.fn()} as unknown as T.WebGLRenderer;
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  const capture=vi.spyOn(T.PMREMGenerator.prototype,'fromScene').mockImplementation(()=>{
    renderer.xr.enabled=false;renderer.autoClear=false;renderer.toneMapping=T.NoToneMapping;
    throw Error('out of target memory');
  });
  try{
    expect(garageProbe(renderer)).toBeUndefined();
    expect(capture).toHaveBeenCalledOnce();
    expect(renderer.setRenderTarget).toHaveBeenCalledWith(surface,2,1);
    expect(renderer.xr.enabled&&renderer.autoClear).toBe(true);
    expect(renderer.toneMapping).toBe(T.ACESFilmicToneMapping);
  }finally{
    capture.mockRestore();
    warn.mockRestore();
    surface.dispose();
  }
});

it('keeps the sun fixed in light space, resizes shadows once and frees them in Performance',()=>{
  const light=new T.DirectionalLight(),s=light.shadow;
  s.camera.right=24;s.camera.left=-24;
  setShadowQuality(light,'high',4096);
  expect(s.mapSize.x).toBe(2048);
  const map=s.map=new T.WebGLRenderTarget(1,1);
  const dispose=vi.spyOn(map,'dispose');
  setShadowQuality(light,'high',4096);
  expect(dispose).not.toHaveBeenCalled();
  for(const [x,y,z] of [[.321,1.72,3.21],[-769.2,17.3,4111.22],[1,0,0]]){
    trackRaceSun(light,x,y,z);
    const direction=light.position.clone().sub(light.target.position);
    expect(direction.distanceTo(new T.Vector3(14,25,12))).toBeLessThan(1e-8);
    const right=new T.Vector3().crossVectors(light.up,direction).normalize();
    const up=new T.Vector3().crossVectors(direction,right).normalize();
    for(const axis of [right,up]){
      const pixel=light.target.position.dot(axis)*2048/48;
      expect(pixel).toBeCloseTo(Math.round(pixel),6);
    }
  }
  setShadowQuality(light,'performance',4096);
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(s.map).toBeNull();
  setShadowQuality(light,'high',1024);
  expect(s.mapSize.x).toBe(1024);
  light.dispose();
});

it('only supersamples low-DPI panels on request and respects the high pixel budget',()=>{
  const presentation=new RacePresentation();
  expect(presentation.resize(390,844,1,'auto')).toBe(1);
  expect(presentation.resize(390,844,1,'high')).toBe(1.5);
  expect(presentation.resize(390,844,1,'performance')).toBe(1);
  expect(presentation.resize(1920,1080,1,'high')**2*1920*1080).toBeLessThanOrEqual(3_700_001);
});

it('seats both instanced finishes on the racing surface with mipmaps and bounded materials',()=>{
  const fixtures=createRacingRoadside(makeTrack('tirana-myslym-shyri'));
  expect(fixtures.children).toHaveLength(2);
  const transform=new T.Matrix4();
  for(const child of fixtures.children){
    const mesh=child as T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
    const map=mesh.material.map!;
    expect(map.generateMipmaps).toBe(true);
    expect(map.userData.ephemeral).toBe(true);
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,transform);
      expect(transform.elements[13]-mesh.geometry.parameters.height/2).toBeCloseTo(ROAD_SURFACE_Y,6);
    }
    mesh.geometry.dispose();mesh.material.dispose();map.dispose();mesh.dispose();
  }
});
