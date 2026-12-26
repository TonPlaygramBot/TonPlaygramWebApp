import {ShaderChunk, Vector4, type MeshStandardMaterial} from 'three';

// Normal strength up close, average linear luminance of the CC0 albedo,
// and a dry roughness estimate and the substrate fill. The scans supply all spatial detail.
const finishes = {
  tile: new Vector4(.8, .416, .68, 0),
  stucco: new Vector4(.94, .427, .83, 0),
  preconcrete: new Vector4(.58, .367, .74, .48)
};
const restore = new WeakMap<MeshStandardMaterial, () => void>();

// Three has already sampled the colour and normal at their filtered metric
// UVs. Change their response before lighting, keeping its tangent frame and
// original normal code for caps and distant walls. No extra texture reads.
const tangentResponse = ShaderChunk.normal_fragment_maps.replace(
  'mapN.xy *= normalScale;',
  `#if defined(USE_MAP) && !defined(FLAT_SHADED)
    float facingUp = abs(dot(normalize(vNormal), viewMatrix[1].xyz));
    float closeWall = (1. - step(.5, facingUp)) * (1. - smoothstep(12., 56., length(vViewPosition)));
    float scanLuminance = dot(sampledDiffuseColor.rgb, vec3(.2126, .7152, .0722));
    float grain = clamp(scanLuminance - soloScan.y, -.22, .18);
    // The raised stone trim covers the tile joints or concrete pits
    // underneath. Keep a fraction of the filtered grain on the stone.
    float stone = 0.;
    #ifdef TIRANA_CENTRAL_TRIM
      stone = closeWall * smoothstep(.006,.047,centralReliefHeight);
    #endif
    mapN.xy *= 1. - .78 * stone;
    float slope = dot(mapN.xy, mapN.xy);
    // Dark pits scatter more light than polished aggregate. Fade subtleties
    // before they alias as the camera recedes down the street.
    float pore = clamp(.65 * slope - 1.65 * grain, 0., 1.);
    // Ordinary shells rise from y=0. Keep the soft contact shade fixed
    // there as the camera turns, letting the surface vary its falloff.
    float grade = cameraPosition.y - dot(vViewPosition, viewMatrix[1].xyz);
    float footing = 1. - smoothstep(.06, .62 + .38 * pore, grade);
    float contact = 1. - smoothstep(.04, .24, grade);
    roughnessFactor = mix(roughnessFactor, clamp(soloScan.z + .21 * pore - grain * .45, .56, .96), closeWall);
    // The weathered concrete diffuse already contains very dark cracks.
    // Lift only those pits towards the mean mineral tone, preserving the
    // original lighting, edge tint and projected window contact shadows.
    // A concrete scan includes shadows from the capture. Roll off that
    // darkest tail so broad faces do not repeat black cavities under the
    // current sun. Keep raised profiles, caps and other finishes unchanged.
    float cavity = (1. - smoothstep(.045, .21, scanLuminance)) * closeWall * soloScan.w;
    mapN.xy *= 1. - .76 * cavity;
    float fill = mix(soloScan.w * closeWall + .72 * cavity, .87, stone);
    float lift = clamp(soloScan.y / max(.06, scanLuminance) - 1., -.24 * stone, 2. + 2. * stone + 4. * cavity);
    diffuseColor.rgb *= 1. + fill * lift;
    float accent = (grain * .85 - pore * .12) * (1. - 2. * soloScan.w * closeWall);
    diffuseColor.rgb *= 1. + closeWall * (accent * (1. - stone) - .14 * footing - .24 * contact);
    roughnessFactor = mix(roughnessFactor, .72, stone);
    mapN.xy *= mix(normalScale, vec2(soloScan.x), closeWall);
  #else
    mapN.xy *= normalScale;
  #endif`
);

/** Only installed while the matching optional manual High normal is owned. */
export function installSoloFacadeResponse(material:MeshStandardMaterial, surface:keyof typeof finishes) {
  if (restore.has(material) || !tangentResponse.includes('soloScan')) return;
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey;
  const prefix = key.call(material);
  material.customProgramCacheKey = () => prefix + ':solo-wall-response-v1';
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material,shader,renderer);
    shader.uniforms.soloScan = {value: finishes[surface]};
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 soloScan;')
      .replace('#include <normal_fragment_maps>', tangentResponse);
  };
  restore.set(material, () => {
    material.customProgramCacheKey = key;
    material.onBeforeCompile = previous;
    restore.delete(material);
  });
}

export function retireSoloFacadeResponse(material:MeshStandardMaterial) {
  restore.get(material)?.();
}
