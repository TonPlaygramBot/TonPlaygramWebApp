import type {MeshStandardMaterial} from 'three';

// Standard box UVs occupy [0,1]. Only the reviewed front face stores
// original metre coordinates above 2 (clay) or below -2 (shutter).
export const streetTrimUv=(kind:1|2,x:number,y:number):[number,number]=>[(kind===1?1:-1)*(2+x),y];

export function installStreetTrimFinish(material:MeshStandardMaterial){
 const previous=material.onBeforeCompile, key=material.customProgramCacheKey;
 material.customProgramCacheKey=()=>key.call(material)+':tirana-trim-relief-v1';
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(material,shader,renderer);
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec2 vCityTrim;')
   .replace('#include <uv_vertex>','#include <uv_vertex>\nvCityTrim=uv;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec2 vCityTrim;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 trimMetres=vec2(abs(vCityTrim.x)-2.,vCityTrim.y);
    vec2 trimPixels=max(fwidth(trimMetres),vec2(.0001));
    float trimTone=1., trimRoughness=roughness;
    if(vCityTrim.x>1.5){
     // Authored fired-clay profile: brick dimensions are appearance only,
     // not surveyed masonry. Fade the rendered joints before they shimmer.
     float course=floor(trimMetres.y/.086);
     vec2 cell=vec2(trimMetres.x/.225+mod(course,2.)*.5,trimMetres.y/.086);
     vec2 line=min(fract(cell),1.-fract(cell));
     vec2 jointAA=trimPixels/vec2(.225,.086);
     vec2 face=smoothstep(vec2(.035),vec2(.065)+jointAA,line);
     float detail=1.-smoothstep(.006,.038,trimPixels.y);
     float tone=fract(dot(floor(cell),vec2(.4142,.7321)));
     trimTone=mix(1.,mix(.71,.94+.17*tone,face.x*face.y),detail);
     trimRoughness=mix(roughness,.90,detail);
    }else if(vCityTrim.x< -1.5){
     // Shutter folds remain opaque at night. The highlight and dark rebate
     // are distinct, and never paint unreviewed glass or open sections.
     float fold=fract(trimMetres.y/.053);
     float detail=1.-smoothstep(.004,.025,trimPixels.y);
     float crease=1.-smoothstep(.08,.20,fold);
     float lip=smoothstep(.63,.80,fold)*(1.-smoothstep(.88,1.,fold));
     trimTone=1.+detail*(.14*lip-.30*crease);
     trimRoughness=mix(roughness,.68,detail);
    }
    diffuseColor.rgb*=trimTone;
    `)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=trimRoughness;');
 };
 material.needsUpdate=true;
 return material;
}
