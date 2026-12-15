import {prepareHumanMaterials} from './street-career/humanMaterials.mjs';

// The Hija portrait has a pale highlight painted into its emissive atlas.
// Mask in the original mesh coordinates (metres), before skinning. This
// keeps the correction on the nose across UV seams and animated head turns.
function softenBridge(material) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => previousKey + ':turi-hija-bridge-v1';
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    const varying = 'varying vec3 vTuriRest;\n';
    shader.vertexShader = varying + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvTuriRest = position;'
    );
    shader.fragmentShader = varying + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       // Preserve shadow detail. Compress only the pale stripe towards
       // the measured neighbouring skin tones in linear colour space.
       float bridge = 1.0 - smoothstep(0.012, 0.021, abs(vTuriRest.x - 0.006));
       bridge *= 1.0 - smoothstep(0.020, 0.024, abs(vTuriRest.y - 1.597));
       bridge *= smoothstep(0.069, 0.078, vTuriRest.z);
       float excess = gl_FrontFacing ? max(totalEmissiveRadiance.g - 0.327, 0.0) : 0.0;
       totalEmissiveRadiance -= bridge * min(totalEmissiveRadiance, excess * vec3(0.58, 0.957, 1.005));`
    );
  };
}

/** Local Tirana 27 hero only. Keep the source GLB and the fallback intact. */
export function prepareTuriPortrait(root, options) {
  const release = prepareHumanMaterials(root, options);
  root.traverse(mesh => {
    if (mesh.isSkinnedMesh && mesh.material?.name === 'Turi multi-view head' &&
        mesh.material.emissiveMap && mesh.material.userData.humanSurfacePrepared &&
        mesh.geometry.attributes.position.count === 130154 && mesh.geometry.index?.count === 288306) {
      softenBridge(mesh.material);
    }
  });
  return release;
}
