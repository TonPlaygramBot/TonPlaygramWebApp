import * as T from 'three';

type DecorativeFinish='cast-stone'|'blue-painted-steel';

/** Local-space decorative finish. Never changes geometry, world placement,
 * colliders, existing asset URLs, texture budget or instance count. */
export function applyDecorativeUrbanFinish(material:T.MeshStandardMaterial,finish:DecorativeFinish){
 const varying='varying vec3 vUrbanFinishLocal;';
 const glsl=finish==='cast-stone'?CAST_STONE:BLUE_STEEL;
 const scanMap=T.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;',
  'diffuseColor.rgb *= mix(vec3(1.),clamp(sampledDiffuseColor.rgb/vec3(.49,.47,.34),vec3(.35),vec3(1.45)),.65); diffuseColor.a *= sampledDiffuseColor.a;');
 material.customProgramCacheKey=()=> 'tpg-urban-finish-v1-'+finish;
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+varying)
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvUrbanFinishLocal=position;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+varying+'\n'+COMMON+'\n'+glsl)
    .replace('#include <map_fragment>',finish==='cast-stone'?scanMap:'#include <map_fragment>')
    .replace('#include <color_fragment>','#include <color_fragment>\nUrbanFinishResult urbanFinish=urbanSurface(vUrbanFinishLocal);\ndiffuseColor.rgb*=urbanFinish.tint;')
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+urbanFinish.roughnessDelta,.28,1.);')
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=clamp(metalnessFactor+urbanFinish.metalnessDelta,0.,1.);');
 };
 return material;
}
const COMMON=`
 struct UrbanFinishResult { vec3 tint; float roughnessDelta; float metalnessDelta; };
 float urbanHash(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
 }
 float urbanNoise(vec3 p){
  vec3 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(urbanHash(q),urbanHash(q+vec3(1,0,0)),f.x),
    mix(urbanHash(q+vec3(0,1,0)),urbanHash(q+vec3(1,1,0)),f.x),f.y),
    mix(mix(urbanHash(q+vec3(0,0,1)),urbanHash(q+vec3(1,0,1)),f.x),
    mix(urbanHash(q+vec3(0,1,1)),urbanHash(q+vec3(1,1,1)),f.x),f.y),f.z);
 }
 float urbanVisible(vec3 p,float start,float stop){
  vec3 d=max(abs(dFdx(p)),abs(dFdy(p)));return 1.-smoothstep(start,stop,max(d.x,max(d.y,d.z)));
 }
`;
const CAST_STONE=`
 UrbanFinishResult urbanSurface(vec3 p){
  // Actual shared CC0 scanned concrete maps provide the relief. The
  // procedural finish merely adds a restrained plinth/contact tone.
  float damp=mix(.86,1.,smoothstep(.025,.14,p.y));
  #ifdef USE_MAP
    return UrbanFinishResult(vec3(damp),0.,0.);
  #else
    float broad=urbanVisible(p,.015,.065);
    float grain=urbanVisible(p,.002,.008);
    float speck=urbanHash(floor(p*115.));
    float mottle=(urbanNoise(p*13.)-.5)*.07*broad;
    return UrbanFinishResult(vec3(damp*(1.+mottle+(speck-.5)*.10*grain)),0.,0.);
  #endif
 }
`;
const BLUE_STEEL=`
 UrbanFinishResult urbanSurface(vec3 p){
  float broad=urbanVisible(p,.022,.085);
  float grain=urbanVisible(p,.0017,.0075);
  float mottling=(urbanNoise(p*12.)-.5)*2.;
  float tiny=urbanHash(floor(p*226.));
  float flakes=urbanHash(floor(p*72.));
  float drip=urbanNoise(vec3(p.x*18.,p.y*4.,p.z*18.));
  float base=mix(.77,1.,smoothstep(.065,.31,p.y));
  float abrasion=smoothstep(.94,.995,flakes)*grain*.45;
  float wash=.085*mottling*broad-.065*drip*broad;
  vec3 tint=vec3(base*(1.+wash+(tiny-.5)*.14*grain));
  tint=mix(tint,vec3(1.30,1.18,.93),abrasion);
  return UrbanFinishResult(tint,-.12*broad+.09*drip*broad+.08*abrasion,.10*abrasion);
 }
`;
