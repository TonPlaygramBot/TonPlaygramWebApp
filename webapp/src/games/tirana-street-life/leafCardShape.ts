import * as T from 'three';

/** Bend existing four-corner leaf planes into shallow folded sprays. There
 * are no new vertices, textures or per-frame updates. The input coordinates
 * are either unit crown space or the upright glTF's local metre coordinates. */
export function foldLeafCards(geometry:T.BufferGeometry,width=1,height=1){
 const {position,normal,uv}=geometry.attributes;
 const corner=new T.Vector3(),centre=new T.Vector3(),face=new T.Vector3();
 if(!position||!normal||!uv||position.count%4)return;
 for(let i=0;i<position.count;i+=4){
  centre.set(0,0,0);
  for(let j=i;j<i+4;j++)centre.add(corner.fromBufferAttribute(position,j));
  centre.multiplyScalar(.25);
  face.fromBufferAttribute(normal,i);
  const bend=(i%8?-.17:.17)*corner.distanceTo(centre);
  for(let j=i;j<i+4;j++){
   const side=(uv.getX(j)-.5)*(uv.getY(j)-.5)*4;
   corner.fromBufferAttribute(position,j).addScaledVector(face,bend*side);
   // Keep the source profile, even at the tips of the upright plane.
   const y=T.MathUtils.clamp(corner.y,0,height);
   position.setXYZ(j,corner.x,y,corner.z);
   // A spray reads as part of the crown. Flat card normals made its
   // whole surface flash dark as the camera passed a grazing angle.
   corner.set(corner.x/width,.11+.8*(y/height-.58),corner.z/width).normalize();
   normal.setXYZ(j,corner.x,corner.y,corner.z);
  }
 }
 geometry.boundingBox=null;geometry.boundingSphere=null;
}

/** Three normally flips the shading normal on the reverse of a double-sided
 * triangle. A crown normal is radial and must not change with the viewer. */
export function lightLeafCards(material:T.MeshStandardMaterial){
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
   '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
 };
 material.customProgramCacheKey=()=>'tirana-leaf-volume-v1';
}

/** Thin mapped leaves admit a small amount of the light that hits their
 * back. Reuse Three's shadowed direct-light sample, never ambient emission:
 * a crown under a roof stays dark and the underside can glow in sunlight. */
export function softenCanopySun(material:T.MeshStandardMaterial){
 const existing=material.onBeforeCompile,cache=material.customProgramCacheKey();
 const knot='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
 const lighting=T.ShaderChunk.lights_physical_pars_fragment.replace(knot,
   `vec3 leafLight = BRDF_Lambert( material.diffuseColor );
    reflectedLight.directDiffuse += irradiance * leafLight;
    float transmitted = max(0.,-dot(geometryNormal,directLight.direction));
    reflectedLight.directDiffuse += .31 * transmitted * directLight.color * leafLight * vec3(.79,1.,.54);`);
 material.onBeforeCompile=(shader,renderer)=>{
  existing.call(material,shader,renderer);
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',lighting);
 };
 material.customProgramCacheKey=()=>cache+':tirana-masked-leaf-light-v1';
}

// The painted alpha edge survives the cutout test on thin tips. Use the
// primary sun *after* shadow attenuation and the already shaded leaf colour.
// Directional lights are unrolled by Three, so only the first adds a rim.
export const sunlitLeafEdges=T.ShaderChunk.lights_fragment_begin.replace(
 /(getDirectionalLightInfo\([\s\S]*?RE_Direct\([^;]+;)/,
 `$1
  #if UNROLLED_LOOP_INDEX == 0
    float leafBack = max(0., -dot(directLight.direction, geometryViewDir));
    float leafMargin = saturate(1.7 * (1. - diffuseColor.a));
    float leafGrazing = 1. - abs(dot(geometryNormal, geometryViewDir));
    float leafRim = leafBack * leafBack * (.065 + .46 * leafMargin + .14 * leafGrazing * leafGrazing);
    reflectedLight.directDiffuse += leafRim * directLight.color *
      BRDF_Lambert(material.diffuseColor) * vec3(1.2, .76, .24);
  #endif`
);

// The source plane texture includes its mottled bark. Superimpose a little
// of the same fine vertical grain used by generated trunks, darkening the
// foot at ground contact. Reuse the existing scene-owned texture.
export function finishPlaneBark(material:T.MeshStandardMaterial,grain:T.Texture){
 material.onBeforeCompile=shader=>{
  shader.uniforms.barkGrain={value:grain};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying float trunkLight;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\ntrunkLight=.63+.42*smoothstep(0.,.74,position.y);');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nuniform sampler2D barkGrain; varying float trunkLight;')
   .replace('#include <map_fragment>',`#include <map_fragment>
    #ifdef USE_MAP
     float grain=texture2D(barkGrain,vMapUv*vec2(3.,.65)).r;
     diffuseColor.rgb*=trunkLight*(.39+.72*grain);
    #endif`);
 };
 material.customProgramCacheKey=()=>'tirana-plane-bark-v1';
}
