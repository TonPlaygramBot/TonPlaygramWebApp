import * as T from 'three';
import type {Surface} from './engine';

export const COURT_WEAR_DEPTH = 2.4;
export const courtWearSurface=(surface:Surface)=>surface==='clay'?1:surface==='grass'?2:0;

/**
 * The base colour texture repeats in the court's long direction for grain
 * density. Baseline abrasions must not repeat at the net. Use the original,
 * untransformed top-face UV instead, with the actual court dimensions.
 */
export function installCourtBaselineFinish(material:T.MeshStandardMaterial) {
  const surface={value:0};
  material.customProgramCacheKey=()=>'tennis-physical-baseline-wear-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.courtWearSurface=surface;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vCourtWear;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCourtWear=vec3(uv,step(.9,normal.y));');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 vCourtWear;
        uniform float courtWearSurface;
      `)
      .replace('#include <color_fragment>',`#include <color_fragment>
        float fromBaseline=min(vCourtWear.y,1.-vCourtWear.y)*23.77;
        float centreDistance=abs(vCourtWear.x-.5);
        float insideSingles=(1.-smoothstep(.30,.40,centreDistance))*
          (1.-.22*smoothstep(.08,.36,centreDistance));
        float playWear=vCourtWear.z*insideSingles*(1.-smoothstep(.45,${COURT_WEAR_DEPTH.toFixed(1)},fromBaseline));
        float courtWear=0.;
        #ifdef USE_MAP
          vec2 metres=vCourtWear.xy*vec2(10.97,23.77);
          // Derivatives run in uniform flow; only occupied baseline zones
          // need the procedural abrasion arithmetic.
          vec2 footprint=fwidth(metres);
          if(playWear>0.){
          vec2 tile=metres/vec2(.46,.22);
          vec2 cell=fract(floor(tile)*vec2(.137,.293));
          float choice=fract(17.17*dot(cell,cell.yx+.71));
          vec2 local=fract(tile)-.5-.60*(cell-.5);
          // Irregular lengths, angles and offsets avoid a printed dash grid.
          local.y+=local.x*(choice-.5)*1.55;
          float detail=1.-smoothstep(.018,.095,max(footprint.x,footprint.y));
          // Fine shoe scrape, not a printed line. Fade before the sub-pixel
          // marks can shimmer on a phone; the broader wear remains.
          float scrape=(1.-smoothstep(.15,.42,length(local*vec2(1.1+.7*choice,2.2+2.4*cell.y))))*step(.58,choice)*detail;
          float abrasionVariation=.5+.5*fract(dot(cell,vec2(5.37,7.71)));
          courtWear=playWear;
          if(courtWearSurface<.5){
            // Painted acrylic: subtle rubber scuffs and loss of the uniform finish.
            diffuseColor.rgb*=1.-playWear*(.046+.13*scrape*(.7+.3*abrasionVariation));
          }else if(courtWearSurface<1.5){
            // Clay: loose dry grit gathers in the turning zone.
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.13,1.10,1.06),playWear*(.42+.45*scrape));
          }else{
            // Grass: worn blades reveal a little of the dry underlying turf.
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.19,.095),
              playWear*(.19+.20*scrape));
          }
          }
        #endif
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(1.+courtWear*(courtWearSurface<.5?-.055:.045)),0.,1.);
      `);
  };
  material.needsUpdate=true;
  return {select(next:Surface){surface.value=courtWearSurface(next);}};
}
