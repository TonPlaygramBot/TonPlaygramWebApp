import {RACING_PUDDLE_HASH,RACING_PUDDLE_MASK,racingPuddleWater} from './raceWetContact.mjs';
import {trackSurface} from './tyreBarrierCore.mjs';
import type {Track} from './simulation.mjs';
import type { MeshStandardMaterial } from 'three';

/** Wet film and shallow puddles on the actual racing road, not floating
 * rectangles. This reuses the road draw, textures and existing PMREM sky.
 * Gameplay, slope, barriers and collision are not touched. */
export function attachRaceRainRoad(material:MeshStandardMaterial,track?:Track) {
 // Reuse the kerb layer's cached road triangles. The procedural mask alone
 // extends beyond the rendered asphalt onto dry shoulders and grass.
 const road=track && trackSurface(track);
 const clock={value:0};
 const phase={
  tint:'#afb3b2',
  fog:'#a5abaa'
 };
 const common=`
varying vec2 rrWetRoadPoint;
uniform float rrWetRoadTime;
${RACING_PUDDLE_HASH}
`;
 material.onBeforeCompile=shader=>{
  shader.uniforms.rrWetRoadTime=clock;
  shader.vertexShader='varying vec2 rrWetRoadPoint;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>',
   '#include <begin_vertex>\nrrWetRoadPoint=position.xz;');
  shader.fragmentShader=common+shader.fragmentShader.replace('#include <color_fragment>',`
#include <color_fragment>
${RACING_PUDDLE_MASK}
// Keep diffuse asphalt near-neutral; actual sky and lamp light supplies colour.
float rrAsphaltLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(rrAsphaltLuma),mix(.55,.87,rrWater))
 * mix(.76,.55,rrWater);
`).replace('#include <roughnessmap_fragment>',`
#include <roughnessmap_fragment>
roughnessFactor=mix(max(.19,roughnessFactor*.60),.125+rrSeed*.055,rrWater);
`).replace('#include <normal_fragment_maps>',`
#include <normal_fragment_maps>
vec2 rrRippleDelta=rrOffset+vec2(.039,-.023);
float rrRippleRadius=max(.015,length(rrRippleDelta));
float rrRippleAge=fract(rrWetRoadTime*.76+rrSeed);
float rrRipple=sin((rrRippleRadius-rrRippleAge*.20)*182.0)
  * (1.0-smoothstep(.009,.037,abs(rrRippleRadius-rrRippleAge*.20)))
  * (1.0-rrRippleAge)*rrWater;
vec2 rrTilt=rrRippleDelta/rrRippleRadius*rrRipple*.052;
vec3 rrWaterNormal=normalize(mat3(viewMatrix)*vec3(rrTilt.x,1.,rrTilt.y));
normal=normalize(mix(normal,rrWaterNormal,rrWater*.88));
`);
 };
 material.customProgramCacheKey=()=> 'racing-asphalt-rain-v2';
 material.needsUpdate=true;
 return {
  phase,
  sampleWater(x:number,z:number) {
   const depth=racingPuddleWater(x,z);
   return depth>0 && road && road.clearance(x,z,.01)>0 ? 0 : depth;
  },
  update(seconds:number,animate:boolean) {
   clock.value=animate&&Number.isFinite(seconds)?seconds:0;
  }
 };
}
