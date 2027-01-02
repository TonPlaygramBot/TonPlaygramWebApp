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
  const sky=weather && skies.get(weather);
  return sky ? ':street-sky-v1:roller-shutter-v1'+(sky.paneRain?':rain-trails-v1:room-depth-v1':'') : '';
}
export function bindStreetSky(shader:Pick<WebGLProgramParametersWithUniforms,'fragmentShader'|'uniforms'>, weather:object) {
  const sky=skies.get(weather);
  if(!sky)return;
  if(sky.paneRain){
    // Only Career links a sky with the wet-glass capability. Interior depth
    // follows that same opt-in even during dry weather.
    shader.fragmentShader='#define TIRANA_ROOM_DEPTH\n#define TIRANA_PANE_RAIN\n'+shader.fragmentShader;
    shader.uniforms.paneRain=sky.paneRain;
  }
  shader.fragmentShader='#define TIRANA_REFLECT_SKY\n'+shader.fragmentShader;
  Object.assign(shader.uniforms,{
    paneCloudMap:sky.densityMap, paneTime:sky.time, paneEconomy:sky.economy,
    paneTop:sky.top, paneHorizon:sky.horizon, paneSun:sky.sunDirection, paneDusk:sky.twilight
  });
}

export const streetSkyGLSL = `
#ifdef TIRANA_REFLECT_SKY
uniform sampler2D paneCloudMap;
#ifdef TIRANA_PANE_RAIN
uniform float paneRain;
#endif
uniform float paneTime, paneDusk;
uniform vec3 paneTop, paneHorizon, paneSun;
uniform bool paneEconomy;

#ifndef FLAT_SHADED
float paneDaylight(vec3 reflectionRay, out vec3 outward) {
  // The half vector bisects the existing world reflection and eye ray.
  // Fade out at grazing incidence where it becomes degenerate.
  vec3 bisector = reflectionRay + normalize(vViewPosition) * mat3(viewMatrix);
  float span = length(bisector);
  outward = bisector / max(span,.001);
  float facing = dot(paneSun, outward);
  return smoothstep(.12,.24,paneSun.y) * smoothstep(.04,.36,facing)
    * (1.-smoothstep(.15,.85,tiranaGlassWeather.x)) * (1.-tiranaGlassWeather.y)
    * smoothstep(.12,.48,span);
}

// The lowest slat is a thicker rail with a rubber foot. Anchor its
// profile to the existing shutter edge, filtering out the narrow seams
// before one pixel covers half a slat. No new samples or silhouette.
float shutterFinish(vec3 reflectionRay, float y, float bottom, float aa, float original) {
  if (paneEconomy || aa >= .022 || paneSun.y <= .12) return original;
  vec3 outward;
  float light = paneDaylight(reflectionRay,outward)*(1.-smoothstep(.006,.022,aa));
  if (light <= .001) return original;
  float course = (y-bottom)*23.;
  float blur = aa*23.;
  float seam = abs(fract(course+.5)-.5);
  float groove = 1.-smoothstep(.04-blur,.10+blur,seam);
  float bevel = 1.-smoothstep(.02-blur,.14+blur,abs(fract(course+.66)-.5));
  float foot = 1.-smoothstep(.13-blur,.18+blur,course);
  float rail = 1.-smoothstep(1.-blur,1.+blur,course);
  float profile = 1.-.14*rail-.49*groove+.48*paneSun.y*bevel;
  return mix(original,mix(profile,.16,foot),light);
}

// Trace from the curtain or glass back through the existing frame.
// A fully raised shutter (bottom = 1) leaves the original opening intact.
// Keep the outdoor reflection, room emission and slats outside the shadow.
float frameSunlight(vec3 reflectionRay, vec2 receiver, vec2 depth, float inset, vec2 barCentre, vec2 barHalf, float aa, float bottom) {
  if (paneEconomy || aa >= .046 || paneSun.y <= .12) return 1.;
  vec3 outward;
  float daylight = paneDaylight(reflectionRay,outward)*(1.-smoothstep(.012,.046,aa));
  if (daylight <= .001) return 1.;
  float facing = dot(paneSun, outward);
  vec2 towardSun = vec2(dot(paneSun.xz,vec2(outward.z,-outward.x)),paneSun.y);
  vec2 aperture = receiver + towardSun * depth / max(.18,facing);
  vec2 rim = vec2(.5-inset) - abs(aperture-.5);
  vec2 bars = abs(aperture-barCentre) - barHalf;
  float edge = min(min(rim.x,rim.y),min(bars.x,bars.y));
  edge = min(edge,bottom-aperture.y);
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
