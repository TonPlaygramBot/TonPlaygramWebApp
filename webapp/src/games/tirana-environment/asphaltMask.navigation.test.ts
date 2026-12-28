// @vitest-environment node
import {expect,it,vi} from 'vitest';
import {DataTexture, MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGFormat, ShaderLib, Texture, type WebGLRenderer} from 'three';
import {applyRaceAsphalt} from '../kartroyale/RaceSurface';
import {attachRaceRainRoad} from '../kartroyale/RaceRainRoad';
import type {Track} from '../kartroyale/simulation.mjs';
import {streetWearBands} from './asphaltWear.mjs';
import {applyStreetWeathering} from '../tirana-neighbourhood/UrbanRoadCells';

const caps = {isWebGL2:true, precision:'highp', maxTextures:16};
const compile = (m:MeshStandardMaterial, capabilities=caps) => {
  const shader = {...ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(shader,{capabilities} as WebGLRenderer);
  return shader;
};

it('shares the linear world mask across city streets and the wet ribbon, composing wear before rain', () => {
  const city = new MeshStandardMaterial({roughnessMap:new Texture()});
  const race = new MeshStandardMaterial({roughnessMap:new Texture()});
  applyStreetWeathering(city,.31);
  attachRaceRainRoad(race);
  applyRaceAsphalt({surface:'asphalt'} as Track,race);
  const dry = compile(city), wet = compile(race);
  const field:DataTexture = dry.uniforms.tiranaBinder.value;
  expect(field.format).toBe(RGFormat);
  expect(field.colorSpace).toBe(NoColorSpace);
  expect([field.wrapS,field.wrapT]).toEqual([RepeatWrapping,RepeatWrapping]);
  expect(field.generateMipmaps).toBe(true);
  expect(field.image.data).toHaveLength(8192);
  expect(wet.uniforms.tiranaBinder.value.image.data).toEqual(field.image.data);
  expect(compile(city).uniforms.tiranaBinder.value).toBe(field);
  for (const {fragmentShader:code} of [dry,wet]) {
    expect(code).toMatch(/^#define TIRANA_BINDER$/m);
    expect(code.match(/textureGrad\(tiranaBinder/g)).toHaveLength(1);
    expect(code).toContain('maskAxes*metres,maskAxes*dx,maskAxes*dy');
    expect(code.indexOf('dFdx(across)')).toBeLessThan(code.indexOf('if(bands<.5)'));
  }
  expect(dry.fragmentShader).toContain('rainFilm*min(1.,tiranaRunoff)*getShadowMask()');
  expect(wet.fragmentShader).not.toContain('getShadowMask()');
  expect(wet.fragmentShader).toMatch(/roughnessFactor\*=trafficWear.y;[\s\S]*roughnessFactor=mix\(.*rrWater\)/);
  const dispose=vi.spyOn(field,'dispose');
  city.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
  race.dispose();
});

it('avoids the field on walks, incomplete scans and limited renderers', () => {
  for(const pavement of [false,true]) {
    const m=new MeshStandardMaterial();
    applyStreetWeathering(m,.22,pavement);
    expect(compile(m).uniforms.tiranaBinder).toBeUndefined();
    m.roughnessMap=new Texture();
    for(const limits of [{maxTextures:8},{precision:'mediump'},{isWebGL2:false},...(pavement?[{}]:[])]) {
      const shader=compile(m,{...caps,...limits});
      expect(shader.uniforms.tiranaBinder).toBeUndefined();
      expect(shader.fragmentShader).not.toContain('uniform sampler2D tiranaBinder;');
    }
    m.dispose();
  }
});

it('keeps the overlay off covered streets, arcades and colonnades',()=>{
  const road={a:[0,0],b:[0,50],w:6.2,tags:{surface:'asphalt'}};
  expect(streetWearBands(road,0)).toBe(2);
  for(const covered of ['yes','arcade','colonnade'])
    expect(streetWearBands({...road,tags:{...road.tags,covered}},0)).toBe(0);
});
