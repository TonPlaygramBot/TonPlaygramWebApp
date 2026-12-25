import * as T from 'three';
import {startOptionalStartupPair} from '../tirana-neighbourhood/optionalStartupPair';

export const TERRACOTTA_ROOF_COLOR='/assets/tirana-streets/environment/ordinary-terracotta-roof-color-v1.webp';
export const TERRACOTTA_ROOF_RESPONSE='/assets/tirana-streets/environment/ordinary-terracotta-roof-response-v1.webp';
export const TERRACOTTA_ROOF_SIZE=512;
type Loader=(url:string)=>Promise<T.Texture>;
const defaultLoad:Loader=url=>new T.TextureLoader().loadAsync(url);

/** Actual scanned roof tile surface. Only pre-existing slope vertices get
 * the material; no inferred building silhouette, placement, roof layout,
 * openings, geometry positions or collision are changed. */
export function installTerracottaRoofPhoto(material:T.MeshStandardMaterial,load:Loader=defaultLoad){
 const oldCompile=material.onBeforeCompile,oldKey=material.customProgramCacheKey;
 const color={value:null as T.Texture|null},response={value:null as T.Texture|null},ready={value:0};
 let dead=false,gate:ReturnType<typeof startOptionalStartupPair<T.Texture>>|undefined;
 material.userData.terracottaPhotoState='waiting';
 const start=()=>{
  if(dead||gate)return;
  gate=startOptionalStartupPair([
   ()=>load(TERRACOTTA_ROOF_COLOR),()=>load(TERRACOTTA_ROOF_RESPONSE)
  ],(a,b)=>{
   const ai=a.image as {width?:number;height?:number}|null|undefined;
   const bi=b.image as {width?:number;height?:number}|null|undefined;
   if(ai?.width!==TERRACOTTA_ROOF_SIZE||ai?.height!==TERRACOTTA_ROOF_SIZE||
      bi?.width!==TERRACOTTA_ROOF_SIZE||bi?.height!==TERRACOTTA_ROOF_SIZE||a===b)
     throw Error('Invalid terracotta scan pair');
   a.colorSpace=T.SRGBColorSpace;b.colorSpace=T.NoColorSpace;
   for(const map of [a,b]){
    map.wrapS=map.wrapT=T.RepeatWrapping;map.minFilter=T.LinearMipmapLinearFilter;
    map.magFilter=T.LinearFilter;map.anisotropy=2;map.generateMipmaps=true;map.needsUpdate=true;
   }
   color.value=a;response.value=b;ready.value=1;
   material.userData.terracottaPhotoState='ready';
  },map=>map.dispose());
  void gate.ready.then(ok=>{if(!ok&&!dead)material.userData.terracottaPhotoState='fallback';});
 };
 material.customProgramCacheKey=()=>oldKey.call(material)+':ordinary-terracotta-photo-v1';
 material.onBeforeCompile=(shader,renderer)=>{
  oldCompile.call(material,shader,renderer);
  const caps=renderer?.capabilities;
  if(caps?.isWebGL2!==true||caps.precision!=='highp'||!Number.isFinite(caps.maxTextures)||caps.maxTextures<16){
   material.userData.terracottaPhotoState='fallback';return;
  }
  shader.uniforms.terracottaPhotoColor=color;
  shader.uniforms.terracottaPhotoResponse=response;
  shader.uniforms.terracottaPhotoReady=ready;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float terracottaSlope;\nvarying float vTerracottaSlope;')
   .replace('#include <uv_vertex>','#include <uv_vertex>\nvTerracottaSlope=terracottaSlope;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying float vTerracottaSlope;\nuniform sampler2D terracottaPhotoColor;\nuniform sampler2D terracottaPhotoResponse;\nuniform float terracottaPhotoReady;')
   .replace('#include <map_fragment>',`
    vec3 beforeRoofPhoto=diffuseColor.rgb;
    #include <map_fragment>
    // Existing UV encodes u/1.84 and slope rise/2.48 in metres; official
    // scan is a 4 m square. Keep the geometry and source UV untouched.
    vec2 roofPhotoUv=vMapUv*vec2(1.84/4.,2.48/4.);
    vec2 roofPhotoDx=dFdx(roofPhotoUv),roofPhotoDy=dFdy(roofPhotoUv);
    float roofPhotoWeight=step(.5,vTerracottaSlope)*terracottaPhotoReady;
    vec3 roofPhotoResponse=vec3(.5,.5,.91);
    if(roofPhotoWeight>.5){
     vec3 scanned=textureGrad(terracottaPhotoColor,roofPhotoUv,roofPhotoDx,roofPhotoDy).rgb;
     // Normalize scanned average radiance to the original roof's neutral
     // material, keeping the existing vertex tint but real tile variation.
     vec3 calibrated=clamp(scanned/vec3(.254940,.186602,.130166)*vec3(.802310,.777852,.753284),vec3(.18),vec3(1.22));
     diffuseColor.rgb=beforeRoofPhoto*calibrated;
     roofPhotoResponse=textureGrad(terracottaPhotoResponse,roofPhotoUv,roofPhotoDx,roofPhotoDy).rgb;
    }`)
   .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,clamp(roofPhotoResponse.b,.42,1.),roofPhotoWeight);`)
   .replace('#include <normal_fragment_maps>',`
    vec3 roofSlopeNormal=normal;
    #include <normal_fragment_maps>
    vec3 roofQ0=dFdx(-vViewPosition),roofQ1=dFdy(-vViewPosition);
    if(roofPhotoWeight>.5){
     // Actual matched OpenGL normal replaces the old baked albedo-as-bump
     // on scan-ready slope faces only. Keep ridge and trim old bump.
     vec3 a=cross(roofQ1,roofSlopeNormal),b=cross(roofSlopeNormal,roofQ0);
     vec3 u=a*roofPhotoDx.x+b*roofPhotoDy.x,v=a*roofPhotoDx.y+b*roofPhotoDy.y;
     float basis=max(dot(u,u),dot(v,v));
     vec2 tilt=(roofPhotoResponse.rg*2.-1.)*.78;
     if(basis>1e-9){
      float nz=sqrt(max(1.-dot(tilt,tilt),.2));
      normal=normalize(roofSlopeNormal*nz+(u*tilt.x+v*tilt.y)*inversesqrt(basis));
     }else normal=roofSlopeNormal;
    }`);
  start();
 };
 const dispose=()=>{
  if(dead)return;dead=true;gate?.cancel();
  color.value?.dispose();response.value?.dispose();color.value=null;response.value=null;ready.value=0;
  material.userData.terracottaPhotoState='disposed';
  material.removeEventListener('dispose',dispose);
 };
 material.addEventListener('dispose',dispose);
 material.needsUpdate=true;
 return material;
}
