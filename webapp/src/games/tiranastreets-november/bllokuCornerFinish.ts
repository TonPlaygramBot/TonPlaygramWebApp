import * as T from 'three';
import {centralStoreys} from '../tirana-city-source/centralStoreys.mjs';
import {facadeEdges, type FacadeEdge} from '../tirana-city-source/sourceCore.mjs';

export const BLLOKU_CORNER_WAY='400645216';
export const BLLOKU_CORNER_PALETTE=Number(BLLOKU_CORNER_WAY)%8;
export const BLLOKU_SHUTTER_U=2;
type Footprint={id:string|number;p:number[][];h:number};
const wallStarts=[10,12,13,14,15,16,17,18,19];
export const reviewedBllokuCorner=(b:Footprint)=>String(b.id)===BLLOKU_CORNER_WAY&&centralStoreys(b)===10;

// This marker goes only on the already rendered corner fronts; caps, party
// walls, covered returns and all unreviewed buildings keep their old colour.
export function markBllokuCorner(geo:T.BufferGeometry,b:Footprint){
 const p=geo.getAttribute('position'), n=geo.getAttribute('normal');
 const marked=new Uint8Array(p.count);
 if(reviewedBllokuCorner(b)){
  const edges=facadeEdges(b.p).filter(e=>wallStarts.includes(b.p.indexOf(e.a)));
  for(let i=0;i<p.count;i++){
   if(Math.abs(n.getY(i))>.5)continue;
   const x=p.getX(i),z=p.getZ(i);
   if(edges.some(e=>{
    const dx=x-e.a[0],dz=z-e.a[1],u=dx*e.ux+dz*e.uz;
    return n.getX(i)*e.nx+n.getZ(i)*e.nz>.999 && Math.abs(dx*e.nx+dz*e.nz)<.001&&u>-.001&&u<e.length+.001;
   }))marked[i]=255;
  }
 }
 geo.setAttribute('bllokuCorner',new T.Uint8BufferAttribute(marked,1,true));
}

// The photo shows an opaque pale roller at the first upper tier of the
// return. Reuse this approximate bay; do not move or add a window opening.
export function bllokuShutterU(b:Footprint,edge:FacadeEdge,row:number,column:number,columns:number){
 return row===0&&column===columns-1&&b.p.indexOf(edge.a)===10&&reviewedBllokuCorner(b)?BLLOKU_SHUTTER_U:0;
}

export function installBllokuCornerPlaster(material:T.MeshStandardMaterial){
 const prev=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.customProgramCacheKey=()=>key.call(material)+':blloku-corner-plaster-v1';
 material.onBeforeCompile=(shader,renderer)=>{
  prev.call(material,shader,renderer);
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float bllokuCorner; varying vec3 vBllokuCorner;')
   .replace('#include <uv_vertex>','#include <uv_vertex>\nvBllokuCorner=vec3(uv.x,position.y,bllokuCorner);');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 vBllokuCorner;')
   .replace('#include <map_fragment>',`#include <map_fragment>
    if(vBllokuCorner.z>.5) {
     // First visible upper storey only. A narrow grime line at the slab
     // and broader occluded strip pick out the worn plaster over the bay.
     float y=vBllokuCorner.y;
     float mask=smoothstep(3.35,3.52,y)*(1.-smoothstep(5.98,6.30,y));
     float band=1.-smoothstep(3.62,4.01,y);
     float seam=1.-smoothstep(.025,.10,abs(y-3.70));
     float streak=pow(.5+.5*cos(vBllokuCorner.x*93.),14.)*(1.-smoothstep(3.79,4.47,y));
     vec3 plaster=diffuseColor.rgb*vec3(1.04,1.055,1.08)*(1.-.27*band-.19*seam-.12*streak);
     diffuseColor.rgb=mix(diffuseColor.rgb,plaster,mask);
    }`);
 };
}
