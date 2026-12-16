import type {MeshStandardMaterial} from 'three';

/**
 * Ground contact on existing civilian walls. Use the horizontal wall tangent
 * and the height above the shell base, never texture UVs (the latter rotate,
 * mirror or change scale on adjacent districts). No change to the silhouette.
 */
export const streetPlinthGLSL = `
vec3 tiranaPlinth(vec3 paint, vec2 wall, vec2 pixel) {
  float y = wall.y;
  float contact = 1.-smoothstep(.025,.44,y);
  float aa = max(.002,pixel.y);
  float detail = 1.-smoothstep(.036,.16,max(aa,pixel.x));
  float course = 1.-smoothstep(.49-aa,.49+aa,y);
  float recess = 1.-smoothstep(.009,.017+aa,abs(y-.465));
  float dripEdge = 1.-smoothstep(.012,.018+aa,abs(y-.498));
  float u = wall.x * 1.12;
  float seam = 1.-smoothstep(.003,.009+pixel.x,abs(fract(u)-.5));
  float block = fract(floor(u)*.618);
  vec3 base = mix(paint,paint.bgr,.19)*(.67+.123*block-.23*seam);
  vec3 surface = mix(paint,base,course*detail);
  return surface*(1.-.38*contact+detail*(.18*dripEdge-.29*recess));
}
`;

// Both central extruders produce zero-based Y and reserve white vertex tint
// for protected shells and caps. Mesh batches can contain both kinds of face.
export function installStreetPlinth(material:MeshStandardMaterial){
  if(material.userData.streetPlinth)return;
  material.userData.streetPlinth=true;
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+':tirana-street-plinth-v1';
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    const varying='\nvarying vec3 vPlinth;\n';
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>'+varying)
      .replace('#include <color_vertex>',`#include <color_vertex>
        vPlinth=vec3(dot(position.xz,vec2(normal.z,-normal.x)),position.y,0.);
        #ifdef USE_COLOR
          if(abs(normal.y)<.5 && min(color.r,min(color.g,color.b))<.998) vPlinth.z=1.;
        #endif`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>'+varying+streetPlinthGLSL)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 plinthPixel = fwidth(vPlinth.xy);
        if(vPlinth.z>.5 && vPlinth.y<.64)
          diffuseColor.rgb=tiranaPlinth(diffuseColor.rgb,vPlinth.xy,plinthPixel);`);
  };
  material.needsUpdate=true;
}
