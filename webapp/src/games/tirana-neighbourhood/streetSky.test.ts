import {expect, it, vi} from 'vitest';
import * as T from 'three';
import {linkStreetSky} from './streetSky';
import {installUpperGlass} from './upperFacade';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {roomGlass} from '../tirana-city-completion/homeWindows';
import {cloudMap} from '../tirana-environment/skyDome';

function compile(material:T.MeshStandardMaterial) {
  const shader={...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>};
  material.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
  return shader;
}

it('uses the same clock, weather and sky map for pane, district and kit glass without taking texture ownership',()=>{
  const weather={value:new T.Vector2(.1,.2)},density=cloudMap();
  const sky={time:{value:15},economy:{value:false},densityMap:{value:density},
    sunDirection:{value:new T.Vector3(0,1,0)},twilight:{value:.15},
    top:{value:new T.Color()},horizon:{value:new T.Color()}};
  linkStreetSky(weather,sky);
  const release=vi.spyOn(density,'dispose');
  const pane=new T.MeshStandardMaterial(),wall=new T.MeshStandardMaterial(),kit=new T.MeshStandardMaterial();
  for(const m of [pane,wall]){
    m.userData.tiranaStreetGlass=true;
    m.userData.streetGlassWeather=weather;
  }
  installUpperGlass(pane,true);
  const atlas=installFacadePhotomaterials(wall,undefined,false);
  roomGlass(kit,'kit',weather);
  for(const m of [pane,wall,kit]){
    const key=m.customProgramCacheKey(),s=compile(m);
    expect(key).toContain('street-sky-v1');
    expect(s.uniforms.paneCloudMap).toBe(sky.densityMap);
    expect(s.uniforms.paneSun).toBe(sky.sunDirection);
    expect(s.uniforms.paneTop).toBe(sky.top);
    expect(s.uniforms.paneHorizon).toBe(sky.horizon);
    expect(s.fragmentShader.match(/#define TIRANA_REFLECT_SKY/g)).toHaveLength(1);
    expect(s.fragmentShader.match(/textureLod\(paneCloudMap/g)).toHaveLength(1);
    expect(s.fragmentShader).toContain('if(paneEconomy || fade*coverage<.001 || night>=.99)');
    sky.time.value+=1;
    sky.economy.value=!sky.economy.value;
    expect(s.uniforms.paneTime.value).toBe(sky.time.value);
    expect(s.uniforms.paneEconomy.value).toBe(sky.economy.value);
    expect(m.customProgramCacheKey()).toBe(key);
    m.dispose();
  }
  atlas.dispose();
  expect(release).not.toHaveBeenCalled();
  density.dispose();
});
it('keeps the original sky fallback in other worlds sharing the same Three runtime',()=>{
  const glass=new T.MeshStandardMaterial();
  glass.userData.tiranaStreetGlass=true;
  glass.userData.streetGlassWeather={value:new T.Vector2()};
  installUpperGlass(glass,true);
  const s=compile(glass);
  expect(s.fragmentShader).not.toContain('#define TIRANA_REFLECT_SKY');
  expect(s.uniforms.paneCloudMap).toBeUndefined();
  expect(glass.customProgramCacheKey()).not.toContain('street-sky-v1');
  glass.dispose();
});
