import * as T from 'three';
import {centralStoreys} from '../tirana-city-source/centralStoreys.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {installScopedWallFinish} from '../tirana-street-detail/wallFinishLifecycle';

export const BLLOKU_FRONTAGE_WAY='400645216';
export const BLLOKU_FRONTAGE_PALETTE=0;
type Footprint={id:string|number;p:number[][];h:number};
const streetFrontStarts=[10,12,13,14,15,16,17,18,19];
export const reviewedBllokuFrontage=(b:Footprint)=>String(b.id)===BLLOKU_FRONTAGE_WAY&&centralStoreys(b)===10;

export function markBllokuFrontage(geo:T.BufferGeometry,b:Footprint){
 const p=geo.getAttribute('position'),n=geo.getAttribute('normal');
 const marker=new Uint8Array(p.count);
 if(reviewedBllokuFrontage(b)){
  const fronts=facadeEdges(b.p).filter(e=>streetFrontStarts.includes(b.p.indexOf(e.a)));
  for(let i=0;i<p.count;i++){
   if(Math.abs(n.getY(i))>.5)continue;
   const x=p.getX(i),z=p.getZ(i);
   if(fronts.some(e=>{
    const dx=x-e.a[0],dz=z-e.a[1],along=dx*e.ux+dz*e.uz;
    return n.getX(i)*e.nx+n.getZ(i)*e.nz>.999&&Math.abs(dx*e.nx+dz*e.nz)<.001&&along>=-.001&&along<=e.length+.001;
   }))marker[i]=255;
  }
 }
 geo.setAttribute('bllokuFrontage',new T.Uint8BufferAttribute(marker,1,true));
}

export function installBllokuFrontage(material:T.MeshStandardMaterial){
 installScopedWallFinish(material,installFrontageShader);
}

function installFrontageShader(material:T.MeshStandardMaterial){
 const previous=material.onBeforeCompile,cacheKey=material.customProgramCacheKey;
 material.customProgramCacheKey=()=>cacheKey.call(material)+':tirana-blloku-frontage-v1';
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(material,shader,renderer);
  shader.vertexShader=shader.vertexShader.replace('#include <common>',
   '#include <common>\nattribute float bllokuFrontage; varying vec4 vBllokuFrontage;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvBllokuFrontage=vec4(position,bllokuFrontage);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
   '#include <common>\nvarying vec4 vBllokuFrontage;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    if(vBllokuFrontage.w>.5){
     // Reviewed first upper frontage only: sun-faded warm render over the
     // shadowed slab edge. Local position keeps the detail pinned to the wall
     // if the packed PBR stage changes the input UV layout later.
     float y=vBllokuFrontage.y;
     float facingSpan=vBllokuFrontage.x+vBllokuFrontage.z;
     float band=smoothstep(3.39,3.52,y)*(1.-smoothstep(6.20,6.32,y));
     float sill=1.-smoothstep(.052,.13,abs(y-3.76));
     float skirt=(1.-smoothstep(3.80,4.08,y));
     float wash=(.5+.5*sin(facingSpan*1.9+sin(facingSpan*.75)));
     float speckle=sin(facingSpan*21.+y*12.)*sin(facingSpan*13.-y*22.);
     vec3 render=diffuseColor.rgb*vec3(1.25,1.21,1.13)*(1.-.055*wash+.018*speckle);
     render*=1.-.37*skirt-.32*sill;
     diffuseColor.rgb=mix(diffuseColor.rgb,render,band);
    }`);
 };
}
