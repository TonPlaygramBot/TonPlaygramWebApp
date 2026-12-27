import {MeshStandardMaterial} from 'three';
import {bindStreetSky,streetSkyKey} from '../tirana-neighbourhood/streetSky';
import {windowReflectionGLSL,type StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';

// Only styles whose panes come from CivicBuildingDetails.window. Arches,
// the bespoke Kryeministria front and shop atlases use other UV layouts.
const rectangular = new Set([
  'interior','education','agriculture','infrastructure','finance',
  'presidency','parliament','hotel-dajti','monarc','children-theatre',
  'archaeology','rectorate','polytechnic-wing','jordan-misja','concert-hall'
]);
export const hasCivicWindows = (style:string) => rectangular.has(style);

export function civicWindowMaterial(color:number, weather:StreetGlassWeather) {
  const material=new MeshStandardMaterial({
    color, name:'Tirana:civic:recessed-glass', roughness:.29, metalness:0
  });
  // BaseCityRenderer connects its sky after the batches are created.
  material.customProgramCacheKey=()=> 'tirana-civic-window-v1'+streetSkyKey(weather);
  material.onBeforeCompile=shader=>{
    shader.uniforms.tiranaGlassWeather=weather;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCivicPane;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCivicPane=uv;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vCivicPane;
        uniform vec2 tiranaGlassWeather;
        ${windowReflectionGLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 rim = .5-abs(vCivicPane-.5);
        vec2 spread = fwidth(vCivicPane);
        float aa = max(.0001,max(spread.x,spread.y));
        float detail = 1.-smoothstep(.027,.085,aa);
        #ifdef TIRANA_REFLECT_SKY
          if (paneEconomy) detail=0.;
        #endif
        if(detail>.001) {
          vec3 view = normalize(vViewPosition);
          vec3 outward = normalize(vNormal);
          vec3 ray = reflect(-view,outward)*mat3(viewMatrix);
          float incidence = abs(dot(view,outward));
          // Match the existing 6 cm central mullion and projecting sill.
          // Contact shadows stay fixed on the glass as the reflected sky moves.
          float mullion = abs(vCivicPane.x-.5)-.01875;
          float gap = min(min(rim.x,rim.y),mullion);
          float occlusion = .47+.53*smoothstep(-aa,.065+aa,gap);
          float seal = smoothstep(.001-aa,.009+aa,gap);
          vec3 room = diffuseColor.rgb*(.66+.48*smoothstep(.04,.93,vCivicPane.y));
          #ifdef TIRANA_REFLECT_SKY
            room *= frameSunlight(ray,vCivicPane,vec2(.044,.035),.006,
                                  vec2(.5,-1.),vec2(.01875,0.),aa,1.);
          #endif
          // Env-mapped scenes already get the environment specular from Three.
          #ifndef USE_ENVMAP
            room = tiranaWindowReflection(ray,incidence,room,.86);
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb,room*occlusion*(.43+.57*seal),detail);
        }`);
    bindStreetSky(shader,weather);
  };
  return material;
}
