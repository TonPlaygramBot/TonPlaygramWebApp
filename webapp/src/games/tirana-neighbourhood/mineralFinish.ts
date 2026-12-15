import * as T from 'three';

// Two bytes per vertex. Distances are measured on the existing shell, not
// against sea level. Half-metre packing still interpolates continuously over
// the whole facade. A raised annex has no false dark band at its lower edge.
export function packClearance(distance:number) {
  return Math.min(255,Math.max(0,Math.round(distance*2)));
}
export function wallClearance(geo:T.BufferGeometry,base:number,top:number,raised=false,eligible=true) {
  const pos=geo.getAttribute('position'),normal=geo.getAttribute('normal');
  const bytes=new Uint8Array(pos.count*2);
  for(let i=0;i<pos.count;i++) {
    const side=eligible && Math.abs(normal.getY(i))<.5;
    bytes[2*i]=side&&!raised ? packClearance(pos.getY(i)-base) : 255;
    bytes[2*i+1]=side ? packClearance(top-pos.getY(i)) : 255;
  }
  geo.setAttribute('cityClearance',new T.BufferAttribute(bytes,2));
}

export const wallVertex = 'attribute vec2 cityClearance; varying vec2 vClearance;';
export const wallVarying = 'varying vec2 vClearance;';
export const wallRead = 'vClearance = cityClearance * .5;';

// Reuse the actual linear albedo sample and its mip chain. Downsampled
// plaster cannot shimmer at distance. No additional sampler or noise pass.
// The two height channels are constant on horizontal and preserved faces.
export const wallGrain = `
  float cityLuma = 0.5;
  #ifdef USE_MAP
    cityLuma = dot(sampledDiffuseColor.rgb, vec3(.2126,.7152,.0722));
  #endif
  float cityNear = 1. - smoothstep(9.,54.,length(vViewPosition));
  float cityContact = (1.-smoothstep(.0,1.08,vClearance.x))*.17
    + (1.-smoothstep(.0,.22,vClearance.x))*.24
    + (1.-smoothstep(.0,.34,vClearance.y))*.18;
  cityContact *= 1.-smoothstep(40.,145.,length(vViewPosition));
  diffuseColor.rgb *= 1.-cityContact;
`;

// Use derivatives before any varying branch. The view-space surface
// gradient follows the real wall, including oblique and mirrored UVs.
// The bounded strength also avoids sharp edges at mip transitions.
export const wallSlope = `
  vec2 citySlope=vec2(dFdx(cityLuma),dFdy(cityLuma));
  float cityRake=clamp((cityLuma-.48)*.32,-.095,.085)*cityNear*cityPorous;
  diffuseColor.rgb*=1.+cityRake;
`;
export const wallRoughness = `
  roughnessFactor=clamp(roughnessFactor-cityRake*.84,.0525,1.);
`;
export const wallNormal = `
  float cityWeight=cityNear*cityPorous;
  if (cityWeight>.001) {
    vec3 crossX=cross(q1,normal), crossY=cross(normal,q0);
    float jac=dot(q0,crossX);
    vec3 slope=citySlope.x*crossX+citySlope.y*crossY;
    vec3 perturb=sign(jac)*slope*min(94.,.0035/max(abs(jac),.0000001));
    normal=normalize(normal-cityWeight*clamp(perturb,vec3(-.25),vec3(.25)));
  }
`;

// The central city uses different map loaders in Racing and Tirana 27.
// Both keep their original PBR maps, roof UVs, tints and lighting model.
export function installCentralMinerals(material:T.MeshStandardMaterial) {
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.customProgramCacheKey=()=>key.call(material)+':tirana-minerals-1';
  material.onBeforeCompile=(shader,r)=>{
    compile.call(material,shader,r);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\n'+wallVertex)
      .replace('#include <uv_vertex>','#include <uv_vertex>\n'+wallRead);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+wallVarying)
      .replace('#include <map_fragment>',`#include <map_fragment>
        ${wallGrain}
        float cityPorous = 1.-step(127.,min(vClearance.x,vClearance.y));
        ${wallSlope}`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+wallRoughness)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);
        ${wallNormal}`);
  };
}
