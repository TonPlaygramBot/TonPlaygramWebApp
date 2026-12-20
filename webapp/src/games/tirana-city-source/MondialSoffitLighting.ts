import * as T from 'three';
const courtyardOutline=[[-133359,8970],[-133712,8092],[-133862,8152],[-134175,7373],[-136587,8341],[-136495,8567],[-136093,9568],[-135921,9999]];
export const MONDIAL_WAY='196893237';
export const MONDIAL_SOFFIT_KEY='mondial:soffit';
type Host={id:string|number;h:number;p:number[][];name?:string};
export const reviewedMondial=(b:Host,height:number)=>String(b.id)===MONDIAL_WAY&&b.name==='Hotel Mondial'&&
 height===19.2&&b.h===19.2&&b.p.length===courtyardOutline.length&&b.p.every(([x,z],i)=>Math.round(x*100)===courtyardOutline[i][0]&&Math.round(z*100)===courtyardOutline[i][1]);
export const mondialNightWeight=(night:number)=>Number.isFinite(night)?T.MathUtils.smoothstep(night,.30,.85):0;
export function mondialSoffitMaterial(color:number,night:{value:number}){
 const m=new T.MeshStandardMaterial({color,roughness:.88,name:'Tirana:Mondial:light reflected by existing plaster'});
 m.onBeforeCompile=shader=>{
  shader.uniforms.mondialNight=night;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec4 vMondialWall;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vec2 n=normal.xz;
    float north=dot(n,vec2(-.37245,-.92805));
    float east=dot(n,vec2(.92805,-.37245));
    vMondialWall=vec4(position,abs(normal.y)<.2&&max(north,east)>.9?1.:0.);
   `);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nuniform float mondialNight; varying vec4 vMondialWall;')
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    if(mondialNight>0. && vMondialWall.w>.5){
     // Spots wash down the main wall below the existing cream slab bands;
     // do not brighten the glass, roof, entrances, pavement or neighbours.
     float y=vMondialWall.y;
     float span=vMondialWall.x*.93-vMondialWall.z*.37;
     float lane=abs(fract(span/3.32)-.5)*2.;
     float soffit=mod(max(19.2-y,0.),3.2);
     float spot=(1.-smoothstep(.12,.64,soffit))*(1.-smoothstep(.07,.43+soffit*.68,lane));
     float course=(1.-smoothstep(.035,.21,soffit))*.08;
     float top=1.-smoothstep(.20,1.0,19.2-y);
     float upper=smoothstep(4.5,4.7,y);
     totalEmissiveRadiance+=vec3(1.,.56,.235)*mondialNight*upper*(spot*.73+course+top*.06);
    }`);
 };
 m.customProgramCacheKey=()=>MONDIAL_SOFFIT_KEY+'-v1';
 return m;
}
