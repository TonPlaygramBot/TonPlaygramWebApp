import * as T from 'three';

/**
 * The existing concrete_pavement scan has six staggered rows and three
 * full-width tiles per 3 m repeat (one metre by half a metre). Keep the
 * scan, mortar profile and normals, but give each whole slab and the broader
 * mineral surface a locally coherent finish instead of a repeated 3 m patch.
 * Absolute metres make the finish continuous across streamed apron cells.
 */
export function apronWeathering(material:T.MeshStandardMaterial) {
  if(material.userData.apronWeathering)return;
  material.userData.apronWeathering=true;
  const baseCompile=material.onBeforeCompile;
  const baseKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>baseKey+'|tirana-apron-mineral-v1';
  material.onBeforeCompile=(shader,renderer)=>{
    baseCompile.call(material,shader,renderer);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 vApronMetres;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvApronMetres=position.xz;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec2 vApronMetres;
      `)
      .replace('#include <color_fragment>',`#include <color_fragment>
        #ifdef USE_MAP
          // Continuous metre-scale patches: weathering is not baked into each repeat.
          vec3 bands=abs(fract(vec3(dot(vApronMetres,vec2(.11,.043)),
            dot(vApronMetres,vec2(-.087,.173)),
            dot(vApronMetres,vec2(.31,-.19)))+vec3(.14,.67,.38))*2.-1.);
          bands=bands*bands*(3.-2.*bands);
          float apronMineral=dot(bands,vec3(.50,.32,.18));
          // Match the staggered joints in the authored scan; fade the per-slab
          // tint before the pixel footprint reaches the joint spacing.
          float slabRow=floor(vApronMetres.y*2.);
          vec2 slabKey=vec2(floor(vApronMetres.x+.5*mod(slabRow,2.)),slabRow);
          vec2 cell=fract(slabKey*vec2(.173,.317));
          float slabTone=fract(17.17*dot(cell,cell.yx+.71))-.5;
          vec2 footprint=fwidth(vApronMetres);
          slabTone*=1.-smoothstep(.055,.28,max(footprint.x,footprint.y));
          diffuseColor.rgb*=mix(vec3(.80,.82,.83),vec3(1.11,1.085,1.05),apronMineral)
            *(1.+.22*slabTone);
        #endif
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        #ifdef USE_MAP
          // Preserve the existing normal and roughness maps and dynamic rain value.
          roughnessFactor=clamp(roughnessFactor*mix(.92,1.08,apronMineral)
            *(1.+.06*slabTone),0.,1.);
        #endif
      `);
  };
  material.needsUpdate=true;
}
