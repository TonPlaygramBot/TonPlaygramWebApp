import * as T from 'three';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {installScopedWallFinish} from '../tirana-street-detail/wallFinishLifecycle';

const profiles={
 '414668129':{height:54.4,code:255,fronts:[2,3,4,5],ring:[[-50331,46697],[-49784,49373],[-49631,49480],[-47621,49084],[-47532,48932],[-48075,46241],[-48231,46114],[-49234,46316],[-49307,45917],[-50298,46096],[-50238,46517]]},
 '256328728':{height:21,code:128,fronts:[1],ring:[[-43103,56398],[-43486,56475],[-43079,58504],[-41795,58247],[-41950,57480],[-42594,57609],[-42727,56948],[-41347,56671],[-41418,56317],[-43054,56646]]}
} as const;
type Footprint={id:string|number;h:number;p:number[][]};
const profile=(id:string|number)=>profiles[String(id) as keyof typeof profiles];
export const samiLanaPalette=(slot:number)=>slot===0||slot===1;
export function reviewedSamiLana(b:Footprint){
 const p=profile(b.id);
 return !!p&&b.h===p.height&&b.p.length===p.ring.length&&b.p.every(([x,z],i)=>Math.round(x*100)===p.ring[i][0]&&Math.round(z*100)===p.ring[i][1]);
}
export function markSamiLana(g:T.BufferGeometry,b:Footprint){
 const p=g.getAttribute('position'),n=g.getAttribute('normal'),a=new Uint8Array(p.count);
 const review=profile(b.id);
 if(review&&reviewedSamiLana(b)){
  const indices:readonly number[]=review.fronts;
  const ends=facadeEdges(b.p).filter(e=>indices.includes(b.p.indexOf(e.a)));
  for(let i=0;i<p.count;i++){
   if(Math.abs(n.getY(i))>.5)continue;
   const x=p.getX(i),z=p.getZ(i);
   if(ends.some(e=>{
    const dx=x-e.a[0],dz=z-e.a[1],u=dx*e.ux+dz*e.uz;
    return n.getX(i)*e.nx+n.getZ(i)*e.nz>.999&&Math.abs(dx*e.nx+dz*e.nz)<.001&&u>=-.001&&u<=e.length+.001;
   }))a[i]=review.code;
  }
 }
 g.setAttribute('samiLanaFinish',new T.Uint8BufferAttribute(a,1,true));
}

export function installSamiLana(material:T.MeshStandardMaterial){installScopedWallFinish(material,attach);}
function attach(material:T.MeshStandardMaterial){
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.customProgramCacheKey=()=>key.call(material)+':sami-lana-reviewed-v1';
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(material,shader,renderer);
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float samiLanaFinish; varying vec4 vSamiLanaFinish;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvSamiLanaFinish=vec4(position,samiLanaFinish);');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec4 vSamiLanaFinish;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    if(vSamiLanaFinish.w>.1){
     float y=vSamiLanaFinish.y;
     if(vSamiLanaFinish.w>.8){
      float span=vSamiLanaFinish.x+vSamiLanaFinish.z;
      float course=fract((y-1.30)/3.2);
      float alternation=mod(floor((y-1.3)/3.2),2.);
      float bay=fract(span/5.4+.29*alternation);
      float tread=smoothstep(.11,.21,bay)*(1.-smoothstep(.76,.88,bay));
      float slab=smoothstep(.16,.235,course)*(1.-smoothstep(.33,.41,course));
      float soffit=smoothstep(.10,.16,course)*(1.-smoothstep(.21,.255,course));
      float angular=smoothstep(.47,.54,bay);
      vec3 stucco=diffuseColor.rgb*vec3(1.26,1.105,.87);
      vec3 tinted=mix(stucco,stucco*vec3(1.10,.85,.71),.78*slab*tread);
      tinted*=1.-soffit*tread*(.17+.16*angular);
      diffuseColor.rgb=mix(diffuseColor.rgb,tinted,smoothstep(5.5,5.83,y)*(1.-smoothstep(45.,47.,y)));
     }else{
      float band=smoothstep(4.25,4.52,y)*(1.-smoothstep(8.35,8.65,y));
      float sill=1.-smoothstep(.06,.14,abs(y-4.87));
      vec3 render=diffuseColor.rgb*vec3(1.09,1.12,1.14)*(1.-.31*sill);
      diffuseColor.rgb=mix(diffuseColor.rgb,render,band);
     }
    }`);
 };
}
