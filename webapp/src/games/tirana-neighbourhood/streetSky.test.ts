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
  expect(glass.customProgramCacheKey()).not.toContain('roller-shutter');
  glass.dispose();
});

it('projects the existing bars in front of the room and keeps sky, blinds and emission separate',()=>{
  const weather={value:new T.Vector2(.12,0)};
  const sky={time:{value:0},economy:{value:false},densityMap:{value:cloudMap()},
    sunDirection:{value:new T.Vector3(-.6,.8,0)},twilight:{value:0},
    top:{value:new T.Color()},horizon:{value:new T.Color()}};
  linkStreetSky(weather,sky);
  const window=new T.MeshStandardMaterial(),wall=new T.MeshStandardMaterial(),kit=new T.MeshStandardMaterial();
  for (const m of [window,wall]) {
    m.userData.tiranaStreetGlass=true;
    m.userData.streetGlassWeather=weather;
  }
  installUpperGlass(window,true);
  const atlas=installFacadePhotomaterials(wall,undefined,false,undefined,true,true);
  roomGlass(kit,'kit',weather);
  try{
    for(const m of [window,wall,kit]) {
      const {fragmentShader:src,uniforms}=compile(m);
      expect(src.match(/float frameSunlight\(/g)).toHaveLength(1);
      expect(src).toContain('paneEconomy || aa >= .046 || paneSun.y <= .12');
      expect(src).toContain('1.-tiranaGlassWeather.y');
      const receiver=src.indexOf('frameSunlight(reflectionRay,');
      expect(receiver).toBeGreaterThan(0);
      expect(src.indexOf('tiranaWindowReflection(reflectionRay,')).toBeGreaterThan(receiver);
      expect(src.slice(receiver,receiver+180)).toContain('1.-shade');
      expect(uniforms.paneSun).toBe(sky.sunDirection);
      expect(uniforms.paneEconomy).toBe(sky.economy);
      // A lowered blind must occlude the sun at the frame, not at the
      // observer's UV. The original room-light and reflection masks remain.
      expect(m.customProgramCacheKey()).toContain('roller-shutter');
      expect(src.match(/float shutterFinish\(/g)).toHaveLength(1);
      const profile=src.slice(src.indexOf('float shutterFinish('),src.indexOf('float frameSunlight('));
      expect(profile).toContain('paneEconomy || aa >= .022 || paneSun.y <= .12');
      expect(profile).not.toMatch(/texture|dFdx|dFdy|fwidth/);
      expect(src).toContain('min(edge,bottom-aperture.y)');
      expect(src.slice(receiver,receiver+160)).toContain('aa,shutterBottom)');
      expect(src).toMatch(/shutterBottom\s*=\s*1\.-drop;/);
      expect(src).toMatch(/shutterFinish\(reflectionRay,(uvPane|pane)\.y,shutterBottom,aa,finish\)/);
      if(m===kit)expect(src).toContain('if(ordinaryWeather && shade>.001)');
      else expect(src).toContain('openGlass*exposed*(1.-shade)');
    }
    const projected=compile(wall).fragmentShader;
    expect(projected).toContain('ordinaryUpperTrim = coverage<.001 && !entryFace');
    expect(projected).toContain('ordinaryUpperTrim && !paneEconomy');
    expect(projected.indexOf('float shade=projectedTrimShade(')).toBeGreaterThan(projected.indexOf('#include <lights_fragment_end>'));
    expect(compile(kit).fragmentShader).toContain('vec2(.0275,.0175)/size');
  }finally{
    atlas.dispose();
    for(const m of [window,wall,kit])m.dispose();
    sky.densityMap.value.dispose();
  }
});

it('binds Career rain only to exposed panes, reusing the existing clock without another sampler',()=>{
  const weather={value:new T.Vector2(1,.2)},paneRain={value:.75},time={value:12};
  linkStreetSky(weather,{paneRain,time});
  const pane=new T.MeshStandardMaterial();
  pane.userData.tiranaStreetGlass=true;
  pane.userData.streetGlassWeather=weather;
  installUpperGlass(pane,true);
  const s=compile(pane);
  expect(s.uniforms.paneRain).toBe(paneRain);
  expect(s.uniforms.paneTime).toBe(time);
  expect(s.fragmentShader).toContain('#define TIRANA_PANE_RAIN');
  expect(s.fragmentShader).toContain('paneRain*openGlass*exposed*(1.-shade)');
  expect(pane.customProgramCacheKey()).toContain('rain-trails-v1');
  pane.dispose();
});
