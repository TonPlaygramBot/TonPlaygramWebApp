import * as T from 'three';

// Source for visible material character, not exact measured colors or holes:
// AS Roma's 22 May 2022 exterior photograph of the stadium's sunshades.
// The existing three authored batches remain precisely three.
export const STADIUM_FIN_TONES=Object.freeze([0x9d1632,0xde2f46,0x292c32] as const);
export function isStadiumFin(style:string,color:number){
 return style==='stadium'&&STADIUM_FIN_TONES.some(tone=>tone===color);
}
const detailNear=.24,detailFar=.7;
export function stadiumFinDetail(pixelFootprint:number){
 const t=Math.min(1,Math.max(0,(pixelFootprint-detailNear)/(detailFar-detailNear)));
 return 1-t*t*(3-2*t);
}
/** Authored satin-coated metal response and an opaque, procedural impression
 * of the visible perforations. No actual cut-outs, additional geometry,
 * copied photography, texture sampling or artificial emissive glow. */
export function stadiumFinMaterial(color:number){
 const material=new T.MeshStandardMaterial({color,roughness:.44,metalness:.28});
 material.name='Tirana:stadium:satin-fin';
 material.customProgramCacheKey=()=>'tirana-stadium-fin-v1';
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec2 vStadiumFinMetres;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvStadiumFinMetres=uv;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec2 vStadiumFinMetres;')
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    // A fine pattern disappears before it becomes subpixel, preventing
    // moire and preserving the plain facade material from a distance.
    vec2 finCell=vStadiumFinMetres/.032;
    vec2 footprint=fwidth(finCell);
    float resolved=1.-smoothstep(${detailNear},${detailFar},max(footprint.x,footprint.y));
    finCell.x+=.5*mod(floor(finCell.y),2.);
    float hole=1.-smoothstep(.15,.24,length(fract(finCell)-.5));
    diffuseColor.rgb*=1.-.26*hole*resolved;
   `);
 };
 return material;
}
