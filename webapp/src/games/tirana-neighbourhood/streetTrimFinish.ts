import type {MeshStandardMaterial} from 'three';

// Standard box UVs occupy [0,1]. Only the reviewed front face stores
// original metre coordinates above 2 (clay), below -2 (shutter),
// starting at 128 (Don Bosko wall backing, U in reviewed edge order),
// or below -128 (Selitë olive awning cloth). Bardhyl aggregate and the
// two molded slot shadows start at 256 and 384, respectively.
const STREET_WALL_U0=128;
const AWNING_U0=128;
const BAR_BALCONY_U0=256;
const BAR_RECESS_U0=384;
export const streetTrimUv=(kind:1|2|3|4|5|6,x:number,y:number):[number,number]=>[
 kind===6?BAR_RECESS_U0+x:kind===5?BAR_BALCONY_U0+x:
 kind===3?STREET_WALL_U0+x:kind===4?-AWNING_U0-x:(kind===1?1:-1)*(2+x),y];

export function installStreetTrimFinish(material:MeshStandardMaterial,reviewedPaintResponse=false){
 const previous=material.onBeforeCompile, key=material.customProgramCacheKey;
 material.customProgramCacheKey=()=>key.call(material)+(reviewedPaintResponse?':tirana-trim-relief-v5':':tirana-trim-relief-v2');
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
    ${reviewedPaintResponse?`if(vCityTrim.x>=${BAR_RECESS_U0.toFixed(1)}){
     // Two molded shadow slots on the existing narrow panel accent.
     // Fade small profile detail before the bands drop below a pixel.
     vec2 lividaSlot=vec2(vCityTrim.x-${BAR_RECESS_U0.toFixed(1)},vCityTrim.y);
     vec2 aa=min(trimPixels,vec2(.20));
     float pair=abs(fract(lividaSlot.x*2.)-.5);
     float span=1.-smoothstep(.36-aa.x,.43+aa.x,pair);
     float recess=smoothstep(.10-aa.y,.30+aa.y,lividaSlot.y)*
      (1.-smoothstep(.63-aa.y,.77+aa.y,lividaSlot.y));
     float edge=smoothstep(.66-aa.y,.76+aa.y,lividaSlot.y)*
      (1.-smoothstep(.84-aa.y,.96+aa.y,lividaSlot.y));
     trimTone=1.+span*(.14*edge-.57*recess)*(1.-smoothstep(.29,.81,trimPixels.y));
     trimRoughness=.93;
    }else if(vCityTrim.x>=${BAR_BALCONY_U0.toFixed(1)}){
     // Procedural grain, not image projection. A higher frequency term
     // reads as exposed aggregate only when the screen can resolve it.
     vec2 aggregate=vec2(vCityTrim.x-${BAR_BALCONY_U0.toFixed(1)},vCityTrim.y);
     float mottling=sin(aggregate.x*13.+sin(aggregate.y*15.))*sin(aggregate.y*17.-aggregate.x*4.6);
     float grit=sin(aggregate.x*192.+sin(aggregate.y*115.))*sin(aggregate.y*136.-aggregate.x*63.);
     trimTone=.96+.067*mottling+.105*grit*(1.-smoothstep(.006,.025,max(trimPixels.x,trimPixels.y)));
     trimRoughness=.94;
    }else if(vCityTrim.x>=${STREET_WALL_U0.toFixed(1)}){
     vec2 wallMetres=vec2(vCityTrim.x-${STREET_WALL_U0.toFixed(1)},vCityTrim.y);
     // The wide pale fields are interrupted by warm masonry and exposed
     // grey slab lines in the 17 February street frame. Whole bands are
     // authored approximations, not a guessed change to storey structure.
     float palePier=smoothstep(15.8,16.0,wallMetres.x)*(1.-smoothstep(23.15,23.35,wallMetres.x));
     float plaster=max(palePier,1.-smoothstep(.36,.52,wallMetres.x));
     float storey=fract((wallMetres.y+.04)/3.2);
     float band=1.-smoothstep(.014,.033+trimPixels.y/3.2,min(storey,1.-storey));
     float course=floor(wallMetres.y/.077);
     vec2 cell=vec2(wallMetres.x/.224+mod(course,2.)*.5,wallMetres.y/.077);
     vec2 line=min(fract(cell),1.-fract(cell));
     vec2 face=smoothstep(vec2(.048),vec2(.102)+trimPixels/vec2(.224,.077),line);
     float detail=1.-smoothstep(.006,.034,trimPixels.y);
     float tone=fract(dot(floor(cell),vec2(.4142,.7321)));
     trimTone=mix(1.,mix(.80,.985+.075*tone,face.x*face.y),(1.-plaster)*(1.-band)*detail);
     vec3 clayTint=vec3(.92,.77,.75);
     vec3 pierTint=vec3(1.03,1.00,.97);
     diffuseColor.rgb*=mix(mix(clayTint,pierTint,plaster),vec3(.65,.72,.82),band);
     trimRoughness=mix(.91,.87,plaster);
    }else `:''}if(vCityTrim.x>1.5){
     // Authored fired-clay profile: brick dimensions are appearance only,
     // not surveyed masonry. Fade the rendered joints before they shimmer.
     float course=floor(trimMetres.y/.086);
     vec2 cell=vec2(trimMetres.x/.225+mod(course,2.)*.5,trimMetres.y/.086);
     vec2 line=min(fract(cell),1.-fract(cell));
     vec2 jointAA=trimPixels/vec2(.225,.086);
     vec2 face=smoothstep(vec2(.035),vec2(.065)+jointAA,line);
     // Both axes represent metres. Convert the width footprint into
     // equivalent course height so oblique views fade the cell tint too.
     float brickCourseFootprint=max(trimPixels.y,trimPixels.x*(.086/.225));
     float detail=1.-smoothstep(.006,.038,brickCourseFootprint);
     float tone=fract(dot(floor(cell),vec2(.4142,.7321)));
     trimTone=mix(1.,mix(.71,.94+.17*tone,face.x*face.y),detail);
     trimRoughness=mix(roughness,.90,detail);
    ${reviewedPaintResponse?`}else if(vCityTrim.x<=-${AWNING_U0.toFixed(1)}){
     // Approximate the light warp stripes on the documented olive cloth.
     // Keep the projected detail stable as stripe spacing goes subpixel.
     float across=(-vCityTrim.x-${AWNING_U0.toFixed(1)})/.235;
     float aa=clamp(trimPixels.x/.235,.003,.24);
     float stripe=1.-smoothstep(.135-aa,.135+aa,abs(fract(across+.5)-.5));
     stripe=mix(.27,stripe,1.-smoothstep(.19,.52,trimPixels.x/.235));
     vec3 linen=vec3(2.25,2.05,1.68);
     diffuseColor.rgb*=mix(vec3(.83,.88,.78),linen,stripe);
     trimRoughness=.94;
`:''}    }else if(vCityTrim.x< -1.5){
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
