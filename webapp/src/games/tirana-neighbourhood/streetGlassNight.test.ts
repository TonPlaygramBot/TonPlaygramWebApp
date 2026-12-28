import {describe,expect,it} from 'vitest';
import * as T from 'three';
import {installUpperGlass,windowReflectionGLSL} from './upperFacade';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {roomGlass} from '../tirana-city-completion/homeWindows';
import {applyWindowLighting} from '../tirana-environment/windowLighting';

const compile=(material:T.MeshStandardMaterial)=>{
 const shader={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}};
 material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
 return shader;
};

describe('night sky radiance for the existing civilian glass tiers',()=>{
 it('changes the sky input rather than the glass reflection weight, keeping coverage and the street proxy',()=>{
  expect(windowReflectionGLSL).toContain('sky = mix(sky,nightSky,night);');
  expect(windowReflectionGLSL).toContain('vec3 exterior = mix(skyline,sky,visibleSky);');
  expect(windowReflectionGLSL).toContain('float strength = coverage*(.24+.62*fresnel);');
  expect(windowReflectionGLSL).not.toContain('1.-.88*night*visibleSky');
  expect(windowReflectionGLSL).toContain('night = clamp(tiranaGlassWeather.y,0.,1.)');
 });

 it('keeps one shared weather uniform and preserves occupancy masks on all three opted-in tiers',()=>{
  const weather={value:new T.Vector2(.1,0)};
  const upper=new T.MeshStandardMaterial(),projected=new T.MeshStandardMaterial(),near=new T.MeshStandardMaterial();
  for(const m of [upper,projected]){
   m.userData.tiranaStreetGlass=true;m.userData.streetGlassWeather=weather;
  }
  installUpperGlass(upper,true);
  const donor=installFacadePhotomaterials(projected,undefined,false);
  roomGlass(near,'kit',weather);
  applyWindowLighting(upper);applyWindowLighting(near);
  try{
   for(const m of [upper,projected,near]){
    const key=m.customProgramCacheKey(),s=compile(m);
    expect(s.uniforms.tiranaGlassWeather).toBe(weather);
    expect(s.fragmentShader.match(/vec3 tiranaWindowReflection\(/g)).toHaveLength(1);
    expect(s.fragmentShader).toContain('sky = mix(sky,nightSky,night);');
    expect(s.fragmentShader).toContain('paintedSkyDaylight=1.-.84*clamp(tiranaGlassWeather.y,0.,1.)*smoothstep(.06,.60,reflectionRay.y);');
    weather.value.y=1;
    expect(m.customProgramCacheKey()).toBe(key);
    expect(s.uniforms.tiranaGlassWeather.value.y).toBe(1);
   }
   expect(compile(upper).fragmentShader).toContain('totalEmissiveRadiance*=paneMask;');
   expect(compile(projected).fragmentShader).toContain('totalEmissiveRadiance *= projectedLight;');
   expect(compile(near).fragmentShader).toContain('totalEmissiveRadiance*=paneLight');
   // Preserve near legacy windows and the existing ordinary-weather flag.
   expect(compile(near).fragmentShader).toContain('if(ordinaryWeather)paintedSkyDaylight=');
   expect(compile(near).fragmentShader).toContain('bay=mod(bay,256.)');
  }finally{donor.dispose();upper.dispose();projected.dispose();near.dispose();}
 });

 it('does not give non-opted legacy material or aged-housing glass a weather uniform or new program key',()=>{
  const weather={value:new T.Vector2(.1,1)};
  const upper=new T.MeshStandardMaterial(),projected=new T.MeshStandardMaterial();
  const near=new T.MeshStandardMaterial(),aged=new T.MeshStandardMaterial();
  installUpperGlass(upper,true);
  const donor=installFacadePhotomaterials(projected,undefined,false);
  roomGlass(near,'kit');roomGlass(aged,'housing',weather);
  try{
   for(const m of [upper,projected,near,aged])expect(compile(m).uniforms.tiranaGlassWeather).toBeUndefined();
   expect(upper.customProgramCacheKey()).toContain('tirana-upper-glass-v8');
   expect(projected.customProgramCacheKey()).toContain('civilian-facade-response-bays-v25');
   expect(near.customProgramCacheKey()).toBe('tirana-apartment-panes-v4');
   expect(aged.customProgramCacheKey()).toBe('tirana-aged-apartment-panes-v2');
  }finally{donor.dispose();upper.dispose();projected.dispose();near.dispose();aged.dispose();}
 });
});

it('limits contact seals to close plain window quads with sky and full detail',()=>{
 const glass=new T.MeshStandardMaterial();
 glass.userData.tiranaStreetGlass=true;
 glass.userData.streetGlassWeather={value:new T.Vector2(.1,0)};
 installUpperGlass(glass);
 const s=compile(glass).fragmentShader;
 expect(s).toContain('if(vTiranaPane.z<.5 && paneDetail>0.)');
 expect(s).toContain('!defined(USE_INSTANCING)');
 expect(s).toContain('!paneEconomy && sealPixel<.035');
 expect(s).toContain('paneMask-=closeSeal*.85*gasket');
 expect(s).not.toContain('#define TIRANA_UPPER_ONLY_GLASS');
 glass.dispose();
});
