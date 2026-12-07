import * as T from 'three';

const colored=new WeakSet<T.Material>();
const finishCacheKey=()=> 'tirana27-inventory-illustrated-v1';
const marker='#include <opaque_fragment>';
const illustrated= `
{
  // Grade the finished light; retain UV details, normal maps, silhouette
  // and all transparency rather than swapping materials or textures.
  const vec3 weights=vec3(0.2126,0.7152,0.0722);
  float inkY=dot(max(outgoingLight,vec3(0.0)),weights);
  float baseY=max(dot(diffuseColor.rgb,weights),0.05);
  float shade=clamp(inkY/baseY,0.0,3.0);
  float edge=clamp(fwidth(shade)*1.6,0.065,0.22);
  float middle=smoothstep(0.42-edge,0.42+edge,shade);
  float sun=smoothstep(0.93-edge,0.93+edge,shade);
  vec3 inkTone=mix(vec3(0.58,0.71,0.93),vec3(0.91,0.97,1.08),middle);
  inkTone=mix(inkTone,vec3(1.11,1.035,0.90),sun);
  vec3 printColor=mix(vec3(inkY),outgoingLight,1.15);
  outgoingLight=mix(outgoingLight,max(vec3(0.0),printColor*inkTone),0.73);
}
${marker}`;

/** Takes a renderer-owned asset root. Does not clone or change its geometry,
 * maps, hierarchy, user data, animation, current color, or render order. */
export function applyIllustratedInventoryFinish(root:T.Object3D){
  root.traverse(object=>{
    if(!(object instanceof T.Mesh))return;
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(!(material instanceof T.MeshStandardMaterial)||material.transparent||colored.has(material)||
         material.onBeforeCompile!==T.Material.prototype.onBeforeCompile||
         material.customProgramCacheKey!==T.Material.prototype.customProgramCacheKey)continue;
      material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace(marker,illustrated);
      };
      material.customProgramCacheKey=finishCacheKey;
      material.needsUpdate=true;
      colored.add(material);
    }
  });
}
