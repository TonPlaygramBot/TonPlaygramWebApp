import {prepareHumanMaterials} from './street-career/humanMaterials.mjs';

// The Hija portrait has baked highlights and a dark patch on opposite profiles.
// Mask in the original mesh coordinates (metres), before skinning. This
// keeps the correction on the nose across UV seams and animated head turns.
function softenBridge(material) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => previousKey + ':turi-hija-bridge-v2';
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
       totalEmissiveRadiance -= bridge * min(totalEmissiveRadiance, excess * vec3(0.58, 0.957, 1.005));

       // In the opposite profile the baked key shadow extends onto the
       // cheek. Lift only the shaded midtones. Leave nostrils, eyelids and
       // the lit side alone, even through gaps in the double-sided mesh.
       float side = smoothstep(-0.027, -0.013, vTuriRest.x)
                  * (1.0 - smoothstep(0.0, 0.008, vTuriRest.x));
       side *= smoothstep(1.570, 1.581, vTuriRest.y)
             * (1.0 - smoothstep(1.608, 1.631, vTuriRest.y));
       side *= smoothstep(0.064, 0.082, vTuriRest.z);
       float level = totalEmissiveRadiance.g;
       float lift = smoothstep(0.010, 0.057, level) * max(0.295 - level, 0.0);
       if (gl_FrontFacing) totalEmissiveRadiance += side * lift * vec3(1.20, 0.67, 0.485);`
    );
  };
}

// The separate hand skin extends inside the cuff. Taper the hidden end
// along the measured Hija forearm axis before skinning, without narrowing
// the palm, moving a joint or changing the shared buffers.
function tuckUnderCuffs(material, sleeve) {
  // The body has its own short wrist ring. Ease that edge inside the
  // hand, and the far edge of the hand inside the sleeve.
  const taper = sleeve ? '0.62 * smoothstep(-0.014, 0.006, along)'
    : '0.32 * (1.0 - smoothstep(-0.018, 0.003, along))';
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + (sleeve ? ':turi-cuff-v1' : ':turi-wrist-v1');
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float wristSide = sign(position.x);
       vec3 wrist = vec3(wristSide * 0.397, 0.938, 0.046);
       vec3 axis = normalize(vec3(wristSide * 0.095, -0.214, 0.074));
       float along = dot(position - wrist, axis);
       vec3 radial = position - wrist - along * axis;
       if (dot(position - wrist, position - wrist) < 0.0081) transformed -= radial * (${taper});`
    );
  };
}

/** Local Tirana 27 hero only. Keep the source GLB and the fallback intact. */
export function prepareTuriPortrait(root, options) {
  const release = prepareHumanMaterials(root, options);
  let skeleton, hands, sleeve;
  root.traverse(mesh => {
    if (mesh.isSkinnedMesh && mesh.material?.name === 'model' &&
        mesh.material.userData.humanSurfacePrepared && mesh.geometry.attributes.position.count === 105634) sleeve = mesh;
    if (mesh.isSkinnedMesh && mesh.material?.name === 'Turi original hands' &&
        mesh.material.userData.humanSurfacePrepared && mesh.geometry.attributes.position.count === 5546) hands = mesh;
    if (mesh.isSkinnedMesh && mesh.material?.name === 'Turi multi-view head' &&
        mesh.material.emissiveMap && mesh.material.userData.humanSurfacePrepared &&
        mesh.geometry.attributes.position.count === 130154 && mesh.geometry.index?.count === 288306) {
      skeleton = mesh.skeleton;
      softenBridge(mesh.material);
    }
  });
  if (skeleton && hands?.skeleton === skeleton && sleeve?.skeleton === skeleton) {
    tuckUnderCuffs(hands.material, false);
    tuckUnderCuffs(sleeve.material, true);
  }
  return release;
}
