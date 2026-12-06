import type { MeshStandardMaterial } from 'three';

/** Wet film and shallow puddles on the actual racing road, not floating
 * rectangles. This reuses the road draw, textures and existing PMREM sky.
 * Gameplay, slope, barriers and collision are not touched. */
export function attachRaceRainRoad(material:MeshStandardMaterial) {
 const clock={value:0};
 const phase={
  tint:'#abb8bf',
  fog:'#9facb4'
 };
 const common=`
varying vec2 rrWetRoadPoint;
uniform float rrWetRoadTime;
float rrWetHash(vec2 p) {
 p=fract(p*vec2(.1031,.11369));
 p+=dot(p,p.yx+19.19);
 return fract((p.x+p.y)*p.x);
}
`;
 material.onBeforeCompile=shader=>{
  shader.uniforms.rrWetRoadTime=clock;
  shader.vertexShader='varying vec2 rrWetRoadPoint;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>',
   '#include <begin_vertex>\nrrWetRoadPoint=position.xz;');
  shader.fragmentShader=common+shader.fragmentShader.replace('#include <color_fragment>',`
#include <color_fragment>
vec2 rrCellSpace=rrWetRoadPoint/4.0;
vec2 rrCell=floor(rrCellSpace);
vec2 rrPatch=fract(rrCellSpace)-.5;
float rrSeed=rrWetHash(rrCell);
vec2 rrCenter=vec2(rrWetHash(rrCell+6.7),rrWetHash(rrCell-3.9))*.22-.11;
vec2 rrOffset=rrPatch-rrCenter;
vec2 rrTurn=vec2(cos(rrSeed*6.283),sin(rrSeed*6.283));
vec2 rrShape=vec2(dot(rrOffset,rrTurn),dot(rrOffset,vec2(-rrTurn.y,rrTurn.x)));
rrShape*=vec2(1.0,1.56+rrSeed*.74);
float rrRadius=length(rrShape);
float rrEdge=.155 + rrSeed*.077
  + .019*sin(rrShape.x*30.0+rrSeed*11.2)*sin(rrShape.y*24.0)
  + .013*sin(rrShape.y*37.0+rrSeed*4.0);
float rrWater=(1.0-smoothstep(rrEdge-.023,rrEdge+.025,rrRadius))
 * step(.35,rrSeed);
diffuseColor.rgb *= mix(vec3(.73,.76,.78),vec3(.49,.55,.58),rrWater);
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
 material.customProgramCacheKey=()=> 'racing-asphalt-rain-v1';
 material.needsUpdate=true;
 return {
  phase,
  update(seconds:number,animate:boolean) {
   clock.value=animate&&Number.isFinite(seconds)?seconds:0;
  }
 };
}
