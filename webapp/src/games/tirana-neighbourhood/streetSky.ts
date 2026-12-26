import type {IUniform, WebGLProgramParametersWithUniforms} from 'three';

// Keep references to the owning atmosphere's existing uniforms off material
// userData (Three deep-copies it on clone). Each city has its own clock.
// The sky remains the only owner of the mipmapped 128px density texture.
type Sky = Record<string,IUniform>;
const skies = new WeakMap<object,Sky>();
export function linkStreetSky(weather:object, sky:Sky) {
  skies.set(weather,sky);
}
export function streetSkyKey(weather?:object) {
  return weather && skies.has(weather) ? ':street-sky-v1' : '';
}
export function bindStreetSky(shader:Pick<WebGLProgramParametersWithUniforms,'fragmentShader'|'uniforms'>, weather:object) {
  const sky=skies.get(weather);
  if(!sky)return;
  shader.fragmentShader='#define TIRANA_REFLECT_SKY\n'+shader.fragmentShader;
  Object.assign(shader.uniforms,{
    paneCloudMap:sky.densityMap, paneTime:sky.time, paneEconomy:sky.economy,
    paneTop:sky.top, paneHorizon:sky.horizon, paneSun:sky.sunDirection, paneDusk:sky.twilight
  });
}

export const streetSkyGLSL = `
#ifdef TIRANA_REFLECT_SKY
uniform sampler2D paneCloudMap;
uniform float paneTime, paneDusk;
uniform vec3 paneTop, paneHorizon, paneSun;
uniform bool paneEconomy;

// Use the dome's world direction, altitude projection, wind and clock.
// A blurred reflection needs only the low-frequency cloud layer. Explicit
// LOD keeps sampling defined even inside the per-window visibility branch.
vec3 reflectedStreetSky(vec3 ray,vec3 fallback,float coverage,float cloud,float night) {
  float distanceToGlass=length(vViewPosition);
  float fade=(1.-smoothstep(28.,78.,distanceToGlass))*smoothstep(.035,.18,ray.y);
  if(paneEconomy || fade*coverage<.001 || night>=.99)return fallback;
  float h=max(0.,ray.y);
  vec2 p=ray.xz/(h+.135)*.195+vec2(.00082,.00028)*paneTime;
  float mass=textureLod(paneCloudMap,p,1.15+1.8*(1.-fade)).r;
  float edge=.625-.36*cloud;
  float veil=smoothstep(edge-.105,edge+.105,mass*.73+.135);
  vec3 air=mix(paneHorizon,paneTop,1.-exp(-3.55*h));
  air*=mix(vec3(1.),vec3(.46,.76,1.12),(1.-cloud)*smoothstep(.01,.48,h));
  float facing=max(dot(paneSun,ray),0.);
  vec3 dusk=mix(vec3(1.,.9,.73),vec3(1.,.48,.16),paneDusk);
  air+=dusk*(.16*pow(facing,14.)+.44*pow(facing,96.))*(1.-cloud);
  vec3 lit=mix(vec3(1.17,1.23,1.30),vec3(.95,.46,.23),paneDusk);
  vec3 shade=mix(vec3(.46,.55,.65),vec3(.17,.23,.31),cloud);
  vec3 sky=mix(air,mix(lit,shade,.29*cloud+.66*smoothstep(edge-.04,edge+.21,mass)),veil*.88);
  return mix(fallback,sky*.84,fade*(1.-smoothstep(.05,.94,night)));
}
#endif
`;
