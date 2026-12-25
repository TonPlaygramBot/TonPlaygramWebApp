import * as T from 'three';
import {shopPlanterClayScan} from './shopPlanterClayScan';
// Existing approved terracotta and soil finish. Plant material comes only
// from the authored GLB and never uses this shader.
export function shopPlanterMaterial(){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.87,side:T.DoubleSide});
 const t=shopPlanterClayScan();
 const retire=()=>{t.dispose();m.removeEventListener('dispose',retire);};m.addEventListener('dispose',retire);
 m.onBeforeCompile=shader=>{
  shader.uniforms.shopClayScan={value:t};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec3 planterFinish; varying vec3 vPotLocal; varying vec3 vPotFinish;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvPotLocal=position;vPotFinish=planterFinish;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    varying vec3 vPotLocal; varying vec3 vPotFinish; uniform sampler2D shopClayScan;
    float potHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    float finish=vPotFinish.x;
    vec3 local=vPotLocal,gx=dFdx(local),gy=dFdy(local);
    vec3 footprint=max(abs(gx),abs(gy));
    float px=max(footprint.x,max(footprint.y,footprint.z)),clayRoughness=0.;
    if(finish<1.5 || (finish>2.5&&finish<3.5)){
      float broadDetail=1.-smoothstep(.009,.035,px),fineDetail=1.-smoothstep(.0019,.007,px);
      vec2 clay=vec2(0.);
      if(broadDetail>0.){
        vec2 angleGradient=vec2(-local.z,local.x)/(max(dot(local.xz,local.xz),.0001)*3.14159265);
        vec2 clayUv=vec2(atan(local.z,local.x)/3.14159265,1.-local.y/.37);
        vec2 dx=vec2(dot(angleGradient,gx.xz),-gx.y/.37),dy=vec2(dot(angleGradient,gy.xz),-gy.y/.37);
        clay=textureGrad(shopClayScan,clayUv,dx,dy).rg-.5;
      }
      float band=sin(local.y*390.+sin(local.x*75.)*.28),contact=mix(.64,1.,smoothstep(.015,.105,local.y));
      diffuseColor.rgb*=contact*(1.+clay.r*(.42*broadDetail+.12*fineDetail)+band*.035*fineDetail);
      clayRoughness=clay.g*.18*broadDetail;
    }else{
      float soil=potHash(floor(local*123.));
      diffuseColor.rgb*=.76+.35*soil*(1.-smoothstep(.003,.012,px));
    }`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    if(vPotFinish.x<1.5)roughnessFactor=clamp(.88+clayRoughness,.04,1.);
    else if(vPotFinish.x<2.5)roughnessFactor=.98;
    else roughnessFactor=clamp(.69+clayRoughness,.04,1.);`);
 };
 m.customProgramCacheKey=()=> 'tirana-shop-planter-clay-only-v3';
 return m;
}
