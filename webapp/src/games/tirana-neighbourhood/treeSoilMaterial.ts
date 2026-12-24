import type {MeshStandardMaterial} from 'three';

/** Shallow soil clods and embedded gravel on the existing square tree-bed
 * tile. Alpha represents height only, never coverage or transparency.
 * Reuse Three's map sample, mip chain, geometry and shadow path. */
export function installTreeSoilRelief(material:MeshStandardMaterial){
 const oldCompile=material.onBeforeCompile,key=material.customProgramCacheKey;
 material.customProgramCacheKey=()=>key.call(material)+':tree-soil-relief-v1';
 material.onBeforeCompile=(shader,renderer)=>{
  oldCompile.call(material,shader,renderer);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <map_fragment>',`
    float soilHeight=0.;
    float soilOpacity=diffuseColor.a;
    #include <map_fragment>
    #ifdef USE_MAP
      // sRGB decoding applies to RGB, not the packed linear alpha height.
      soilHeight=sampledDiffuseColor.a*.018;
      diffuseColor.a=soilOpacity;
    #endif
   `)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    #ifdef USE_MAP
      // Derivatives in view-space metres avoid stretching clod height
      // when a smaller approved square uses the identical 128 px tile.
      vec3 soilDx=dFdx(-vViewPosition),soilDy=dFdy(-vViewPosition);
      vec2 soilSlope=vec2(dFdx(soilHeight),dFdy(soilHeight));
      float soilPixel=max(length(soilDx),length(soilDy));
      float soilDetail=1.-smoothstep(.007,.028,soilPixel);
      if(soilDetail>.001){
        vec3 soilR1=cross(soilDy,normal),soilR2=cross(normal,soilDx);
        float soilDet=dot(soilDx,soilR1);
        if(abs(soilDet)>1e-10){
          vec3 soilGradient=sign(soilDet)*(soilR1*soilSlope.x+soilR2*soilSlope.y)/abs(soilDet);
          soilGradient*=min(1.,.55/max(length(soilGradient),1e-8));
          normal=normalize(normal-soilGradient*soilDetail);
        }
      }
    #endif
   `);
 };
 material.needsUpdate=true;
 return material;
}
