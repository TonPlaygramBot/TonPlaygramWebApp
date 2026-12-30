// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {CinematicAtmosphere} from './CinematicAtmosphere';
import {bindSky,followVehicleSky,registerVehicleSky} from './vehicleSky';
import {CareerSky} from './CareerSky';
import {environmentAt} from './weatherCore.mjs';
import {careerClimate} from './careerClimate.mjs';

afterEach(()=>vi.unstubAllGlobals());

function fixture(career=true,seed=24){
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(60,390/844,.05,800);
  camera.position.set(19,1.7,-55);
  const renderer={toneMapping:T.ACESFilmicToneMapping,capabilities:{maxTextures:16}} as T.WebGLRenderer;
  const city=new CinematicAtmosphere(scene,renderer,seed,true,career);
  return {city,scene,camera,renderer};
}

it('Career shares buffers and caps both precipitation passes, dampens flashes and releases them',()=>{
  const {city,camera,scene}=fixture();
  const ice=scene.getObjectByName('Career · snowfall and hail') as T.Points<T.BufferGeometry,T.ShaderMaterial>;
  const rain=scene.getObjectByName('Local rain') as T.LineSegments<T.BufferGeometry,T.ShaderMaterial>;
  expect(rain.geometry).toBe(ice.geometry);
  city.update(94.9,camera);
  expect(city.skyUniforms.flash.value).toBeGreaterThan(.75);
  city.reducedMotion=true;
  city.update(94.9,camera);
  expect(city.skyUniforms.flash.value).toBe(0);
  city.update(198,camera,true,3.1);
  expect(ice.visible&&rain.visible).toBe(true);
  expect(ice.geometry.drawRange.count).toBe(360);
  expect(ice.material.uniforms.floorY.value).toBe(3.1);
  expect(ice.material.uniforms.wind).toBe(rain.material.uniforms.wind);
  const geometry=vi.spyOn(ice.geometry,'dispose'),material=vi.spyOn(ice.material,'dispose');
  city.dispose();
  expect(geometry).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
  expect(scene.getObjectByName(ice.name)).toBeUndefined();
});

it('snow replaces rain without displacing the shared street geometry',()=>{
  const {city,camera,scene}=fixture(true,301);
  city.update(72,camera);
  expect(city.current.snow).toBeGreaterThan(.9);
  expect(city.puddles.group.visible).toBe(false);
  expect(scene.getObjectByName('Local rain')!.visible).toBe(false);
  expect(scene.getObjectByName('Career · snowfall and hail')!.visible).toBe(true);
  city.dispose();
});

it('other modes retain original weather, shaders and no extra fetch',()=>{
  const {city,camera,scene}=fixture(false);
  const request=vi.fn();
  vi.stubGlobal('window',{});vi.stubGlobal('fetch',request);
  city.update(198,camera);
  expect(city.current).toEqual(environmentAt(24,198));
  expect(city.skyUniforms.skyRadiance).toBeUndefined();
  expect(scene.getObjectByName('Career · snowfall and hail')).toBeUndefined();
  expect(request).not.toHaveBeenCalled();
  city.dispose();
});

it('swaps the texture, not the uniform, then releases the atlas on exit',async()=>{
  const sky=new CareerSky(),u=sky.uniforms;
  const previous=vi.spyOn(u.skyRadiance.value,'dispose');
  vi.stubGlobal('window',{});
  const request=vi.fn(async()=>new Response(new Uint8Array(65536)));
  vi.stubGlobal('fetch',request);
  const p=careerClimate(24,198,environmentAt(24,198));
  sky.update(p,198);
  await vi.waitFor(()=>expect(u.skyRadiance.value.image.width).toBe(256));
  expect(previous).toHaveBeenCalledTimes(1);
  const final=vi.spyOn(u.skyRadiance.value,'dispose');
  sky.update(p,199);sky.update(p,201);
  expect(u.skyWeight.value).toBe(1);
  expect(request).toHaveBeenCalledTimes(1);
  sky.dispose();
  expect(final).toHaveBeenCalledTimes(1);
});

it('ignores a truncated sky file and late responses after disposal',async()=>{
  vi.stubGlobal('window',{});
  for(const early of [false,true]){
    const sky=new CareerSky(),p=careerClimate(1,72,environmentAt(1,72));
    let resolve!:(r:Response)=>void;
    vi.stubGlobal('fetch',()=>new Promise<Response>(done=>{resolve=done;}));
    sky.update(p,72);
    if(early)sky.dispose();
    resolve(new Response(new Uint8Array(early?65536:132)));
    await new Promise(done=>setTimeout(done,0));
    expect(sky.uniforms.skyRadiance.value.image.width).toBe(1);
    expect(sky.uniforms.skyWeight.value).toBe(0);
    if(!early)sky.dispose();
  }
});

it('links street and car specular light to the same dome without allocating a second probe',()=>{
  const {city,camera,renderer}=fixture();
  const unregister=registerVehicleSky(renderer,city.skyUniforms);
  const car=new T.MeshStandardMaterial();followVehicleSky(car);
  const shader=()=>({fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}} as T.WebGLProgramParametersWithUniforms);
  const paint=shader(),street=shader();
  car.onBeforeCompile(paint,renderer);
  bindSky(street,renderer);
  city.update(198,camera);
  for(const s of [paint,street]){
    expect(s.fragmentShader).toContain('skyRelief(reflectVec,citySun)');
    expect(s.uniforms.skyRadiance).toBe(city.skyUniforms.skyRadiance);
    expect(s.uniforms.skyMix).toBe(city.skyUniforms.skyMix);
  }
  unregister();const released=shader();bindSky(released,renderer);
  expect(released.uniforms).toEqual({});
  car.dispose();city.dispose();
});
