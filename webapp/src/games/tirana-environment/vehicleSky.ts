import {radianceGLSL} from './skyRelief.mjs';
import {MeshStandardMaterial,type WebGLProgramParametersWithUniforms,ShaderChunk,type IUniform,type WebGLRenderer} from 'three';

// Keep the probe and the GLB owned by their respective scenes. A material
// prepared in a loader may render on another canvas later.
type Sky=Record<string,IUniform>;
const skies=new WeakMap<WebGLRenderer,Sky>();
const installed=new WeakSet<MeshStandardMaterial>();

export function registerVehicleSky(renderer:WebGLRenderer,sky:Sky){
  skies.set(renderer,sky);
  return ()=>{ if(skies.get(renderer)===sky)skies.delete(renderer); };
}

// The city PMREM supplies the stationary lower hemisphere and block silhouettes.
// In the exposed sky, colour the existing specular sample with the *current*
// zenith, horizon and sun. Three still applies its own Fresnel, AO and exposure.
const source=ShaderChunk.envmap_physical_pars_fragment;
const original='return envMapColor.rgb * envMapIntensity;';
const vehicleIBL=`
uniform vec3 cityZenith, cityHorizon, citySun;
uniform float cityCloud, cityNight, cityDusk;
`+source.replace(original,`
    float openSky = smoothstep(0.19,0.69,envMapColor.g)*smoothstep(-0.12,0.18,reflectVec.y);
    float skyHeight = smoothstep(0.,.93,reflectVec.y);
    vec3 sky = mix(cityHorizon,cityZenith,skyHeight);
    float gloss = 1. - roughness;
    float solar = max(0.,dot(reflectVec,citySun));
    float disk = pow(solar, 12. + 96.*gloss) * gloss*gloss;
    disk *= smoothstep(-.02,.15,citySun.y)*(1.-cityNight)*(1.-cityCloud);
    vec3 sunTint=mix(vec3(1.,.94,.81),vec3(1.,.59,.29),cityDusk);
    vec3 ambient = envMapColor.rgb * mix(vec3(1.),vec3(.48,.58,.74),cityNight);
    return mix(ambient, sky * 1.55 + sunTint * (disk*4.2), openSky * (.92-.45*roughness)) * envMapIntensity;
`);

// Share one exposure atlas with the dome. Keep the mobile PMREM, including
// its lower hemisphere and occlusion. No extra scene pass on wet streets.
const careerIBL=radianceGLSL+vehicleIBL.replace('float solar =',`
    sky *= mix(1.,skyRelief(reflectVec,citySun),.73*gloss);
    float solar =`);
export function bindSky(shader:WebGLProgramParametersWithUniforms,renderer:WebGLRenderer,careerOnly=true) {
  const sky=skies.get(renderer);
  if(!sky || !source.includes(original) || (careerOnly && !sky.skyRadiance))return;
  const relief=sky.skyRadiance && renderer.capabilities?.maxTextures>=16;
  Object.assign(shader.uniforms,{
    cityZenith:sky.top,cityHorizon:sky.horizon,citySun:sky.sunDirection,
    cityCloud:sky.cloud,cityNight:sky.night,cityDusk:sky.twilight
  });
  if(relief)Object.assign(shader.uniforms,{
    skyRadiance:sky.skyRadiance, skyMix:sky.skyMix, skyWeight:sky.skyWeight
  });
  shader.fragmentShader=shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',relief?careerIBL:vehicleIBL);
}

export function followVehicleSky(material:MeshStandardMaterial){
  if(installed.has(material)||material.envMap||!source.includes(original))return;
  installed.add(material);
  const previous=material.onBeforeCompile, key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+':street-vehicle-sky-1';
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    bindSky(shader,renderer,false);
  };
  material.needsUpdate=true;
}
