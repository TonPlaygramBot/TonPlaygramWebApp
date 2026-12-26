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

#ifndef FLAT_SHADED
// Trace from the curtain or glass back through the existing frame. Work
// in pane coordinates so a rotated house and its instanced kit agree.
// Do not shadow the outdoor reflection, room emission or exterior blinds.
float frameSunlight(vec3 reflectionRay, vec2 receiver, vec2 depth, float inset, vec2 barCentre, vec2 barHalf, float aa) {
  if (paneEconomy || aa >= .046 || paneSun.y <= .12) return 1.;
  // The half vector bisects the existing world reflection and eye ray.
  // Fade out at grazing incidence where it becomes degenerate.
  vec3 bisector = reflectionRay + normalize(vViewPosition) * mat3(viewMatrix);
  float span = length(bisector);
  vec3 outward = bisector / max(span,.001);
  float facing = dot(paneSun, outward);
  float daylight = smoothstep(.12,.24,paneSun.y) * smoothstep(.04,.36,facing)
    * (1.-smoothstep(.15,.85,tiranaGlassWeather.x)) * (1.-tiranaGlassWeather.y)
    * (1.-smoothstep(.012,.046,aa)) * smoothstep(.12,.48,span);
  if (daylight <= .001) return 1.;
  vec2 towardSun = vec2(dot(paneSun.xz,vec2(outward.z,-outward.x)),paneSun.y);
  vec2 aperture = receiver + towardSun * depth / max(.18,facing);
  vec2 rim = vec2(.5-inset) - abs(aperture-.5);
  vec2 bars = abs(aperture-barCentre) - barHalf;
  float edge = min(min(rim.x,rim.y),min(bars.x,bars.y));
  float penumbra = aa + .008;
  float sun = smoothstep(-penumbra,penumbra,edge);
  return 1. - daylight * (.59 - .66*sun);
}
#endif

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
