import { expect, test } from 'vitest';
import * as T from 'three';
import { applyWindowLighting } from '../tirana-environment/windowLighting';
import { installFacadePhotomaterials } from './facadePhotomaterials';
import { linkStreetSky } from './streetSky';
import { installUpperGlass } from './upperFacade';

function compile(material:T.MeshStandardMaterial) {
  const shader={...T.ShaderLib.standard, uniforms:{} as Record<string,T.IUniform>};
  material.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms, {} as T.WebGLRenderer);
  return shader;
}

test('Career shares close residential depth between physical and projected glass, without a new sampler',()=>{
  const weather={value:new T.Vector2()}, economy={value:false}, paneRain={value:0};
  const glass=new T.MeshStandardMaterial(), wall=new T.MeshStandardMaterial();
  for (const material of [wall,glass]) {
    material.userData.tiranaStreetGlass=true;
    material.userData.streetGlassWeather=weather;
  }
  linkStreetSky(weather,{economy,paneRain});
  installUpperGlass(glass);
  applyWindowLighting(glass);
  const atlas=installFacadePhotomaterials(wall,undefined,false,undefined,true,false,true);
  try {
    for (const material of [glass,wall]) {
      const {fragmentShader:src,uniforms}=compile(material);
      expect(material.customProgramCacheKey()).toContain('room-depth-v1');
      expect(src).toContain('#define TIRANA_ROOM_DEPTH');
      expect(src.match(/float tiranaInterior\(/g)).toHaveLength(1);
      const body=src.slice(src.indexOf('float tiranaInterior('),src.indexOf('vec4 tiranaPane('));
      expect(body).not.toMatch(/sampler|texture|uniform|discard/);
      expect(src).toContain('!paneEconomy && !slim && style > 0. && style < 7. && aa < .035');
      expect(src).toContain('tiranaRoomTransfer*step(.42,occupied)');
      expect(src.indexOf('tiranaInterior(inset,slope,draw,aa)')).toBeLessThan(src.indexOf('tiranaWindowReflection(reflectionRay,'));
      expect(uniforms.paneEconomy).toBe(economy);
      expect(uniforms.paneRain).toBe(paneRain);
    }
  } finally { atlas.dispose(); glass.dispose(); wall.dispose(); }
});

test('shared glass without a Career sky keeps the old program variant',()=>{
  const weather={value:new T.Vector2()};
  linkStreetSky(weather,{economy:{value:false}});
  const glass=new T.MeshStandardMaterial();
  glass.userData.tiranaStreetGlass=true;
  glass.userData.streetGlassWeather=weather;
  installUpperGlass(glass);
  try {
    expect(compile(glass).fragmentShader).not.toContain('#define TIRANA_ROOM_DEPTH');
    expect(glass.customProgramCacheKey()).not.toContain('room-depth-v1');
  } finally { glass.dispose(); }
});
