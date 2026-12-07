import * as T from 'three';

type SurfaceKind='architecture'|'vegetation';
const colorStage='#include <opaque_fragment>';

// Work in linear light, before the engine's existing tone mapping and fog.
// Shape shadow values without replacing maps, normals, or alpha cutouts.
function colorPass(kind:SurfaceKind) {
  const palette=kind==='vegetation'
    ? {saturation:'1.24',amount:'0.42',cool:'vec3(0.79, 0.94, 1.07)',warm:'vec3(1.09, 1.06, 0.90)'}
    : {saturation:'1.19',amount:'0.36',cool:'vec3(0.84, 0.93, 1.11)',warm:'vec3(1.09, 1.01, 0.89)'};
  return `
    {
      const vec3 tpgWeights = vec3(0.2126, 0.7152, 0.0722);
      float tpgLum = dot(outgoingLight, tpgWeights);
      float tpgAlbedo = max(dot(diffuseColor.rgb, tpgWeights), 0.055);
      float tpgLight = clamp(tpgLum / tpgAlbedo, 0.0, 3.0);
      float tpgEdge = clamp(fwidth(tpgLight) * 1.55, 0.04, 0.16);
      float tpgBand = 0.78 + 0.23 * smoothstep(0.72-tpgEdge, 0.72+tpgEdge, tpgLight)
                           + 0.09 * smoothstep(1.20-tpgEdge, 1.20+tpgEdge, tpgLight);
      vec3 tpgHue = mix(vec3(tpgLum), outgoingLight, ${palette.saturation});
      vec3 tpgTint = mix(${palette.cool}, ${palette.warm}, smoothstep(0.45,1.35,tpgLight));
      outgoingLight = mix(outgoingLight, max(vec3(0.0),tpgHue*tpgTint*tpgBand), ${palette.amount});
    }
    ${colorStage}`;
}

// Renderer-owned materials only. Preserve specialized shaders and imported
// transparency, and restore the exact previous hooks when leaving the mode.
export class CityIllustratedMaterials {
  private hooks=new Map<T.MeshStandardMaterial,{
    hook:T.Material['onBeforeCompile'];cache:T.Material['customProgramCacheKey'];
  }>();
  apply(material:T.Material,kind:SurfaceKind){
    if(!(material instanceof T.MeshStandardMaterial)||material.transparent||this.hooks.has(material)||
      material.onBeforeCompile!==T.Material.prototype.onBeforeCompile||
      material.customProgramCacheKey!==T.Material.prototype.customProgramCacheKey)return;
    this.hooks.set(material,{hook:material.onBeforeCompile,cache:material.customProgramCacheKey});
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace(colorStage,colorPass(kind));
    };
    material.customProgramCacheKey=()=>`tpg-city-illustrated-1:${kind}`;
    material.needsUpdate=true;
  }
  restore(){
    for(const [material,saved] of this.hooks){
      material.onBeforeCompile=saved.hook;material.customProgramCacheKey=saved.cache;
      material.needsUpdate=true;
    }
    this.hooks.clear();
  }
}
