import * as T from 'three';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {installScopedWallFinish} from '../tirana-street-detail/wallFinishLifecycle';

export const COKO_FRONTAGE_WAY='405307925';
export const COKO_FRONTAGE_PALETTE=Number(COKO_FRONTAGE_WAY)%8;
const outline=[
 [-23051,66663],[-22400,66521],[-22358,66715],[-20335,66275],[-20382,66056],
 [-19722,65913],[-20144,63970],[-20824,64118],[-20525,65494],[-20987,65594],
 [-21166,64773],[-22352,65031],[-22164,65895],[-22738,66019],[-23065,64517],
 [-23314,64571],[-23419,64089],[-23895,64193],[-23754,64842],[-23461,64778]
] as const;
type Footprint={id:string|number;h:number;p:number[][]};
export const reviewedCokoFrontage=(b:Footprint)=>String(b.id)===COKO_FRONTAGE_WAY&&b.h===24&&
 b.p.length===outline.length&&b.p.every(([x,z],i)=>Math.round(x*100)===outline[i][0]&&Math.round(z*100)===outline[i][1]);

export function markCokoFrontage(geo:T.BufferGeometry,b:Footprint){
 const p=geo.getAttribute('position'),n=geo.getAttribute('normal');
 const mask=new Uint8Array(p.count);
 if(reviewedCokoFrontage(b)){
  const faces=facadeEdges(b.p).filter(e=>[0,2,4].includes(b.p.indexOf(e.a)));
  for(let i=0;i<p.count;i++){
   if(Math.abs(n.getY(i))>.5)continue;
   const x=p.getX(i),z=p.getZ(i);
   const face=faces.find(e=>{
    const dx=x-e.a[0],dz=z-e.a[1],u=dx*e.ux+dz*e.uz;
    return n.getX(i)*e.nx+n.getZ(i)*e.nz>.999&&Math.abs(dx*e.nx+dz*e.nz)<.001&&u>=-.001&&u<=e.length+.001;
   });
   if(face)mask[i]=b.p.indexOf(face.a)===2?255:128;
  }
 }
 geo.setAttribute('cokoFrontage',new T.Uint8BufferAttribute(mask,1,true));
}

export function installCokoFrontage(material:T.MeshStandardMaterial){
 installScopedWallFinish(material,attachCoko);
}
function attachCoko(material:T.MeshStandardMaterial){
 const prev=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.customProgramCacheKey=()=>key.call(material)+':tirana-coko-frontage-v1';
 material.onBeforeCompile=(shader,r)=>{
  prev.call(material,shader,r);
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float cokoFrontage; varying vec3 vCokoFrontage;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvCokoFrontage=vec3(position.x,position.y,cokoFrontage);');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 vCokoFrontage;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    if(vCokoFrontage.z>.1){
     float y=vCokoFrontage.y;
     float zone=smoothstep(4.40,4.58,y)*(1.-smoothstep(12.68,12.92,y));
     vec3 wall=diffuseColor.rgb*vec3(1.14,1.15,1.09);
     if(vCokoFrontage.z>.8){
      float x=vCokoFrontage.x;
      // Painted balcony fascia and recessed underside; appearance only.
      // No balcony, egress, glazing, or shop opening is moved or introduced.
      float bays=max(smoothstep(-222.9,-222.52,x)*(1.-smoothstep(-217.32,-216.94,x)),
        smoothstep(-212.66,-212.28,x)*(1.-smoothstep(-207.58,-207.20,x)));
      float h=y+.080*(1.-bays);
      float fascia=max(1.-smoothstep(.20,.28,abs(h-7.43)),1.-smoothstep(.20,.28,abs(h-10.54)))*bays;
      float underside=max(1.-smoothstep(.075,.14,abs(h-7.11)),1.-smoothstep(.075,.14,abs(h-10.22)))*bays;
      float creamSill=(1.-smoothstep(.095,.18,abs(h-4.92)))*bays;
      wall=mix(wall,wall*vec3(1.03,.63,.53),fascia*.86);
      wall*=1.-.34*underside+.10*creamSill;
     }
     diffuseColor.rgb=mix(diffuseColor.rgb,wall,zone);
    }`);
 };
}
