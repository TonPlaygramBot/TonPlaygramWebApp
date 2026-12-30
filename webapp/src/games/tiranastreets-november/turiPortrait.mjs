import {prepareHumanMaterials} from './street-career/humanMaterials.mjs';

// The Hija portrait has baked highlights and a dark patch on opposite profiles.
// Mask in the original mesh coordinates (metres), before skinning. This
// keeps each correction anchored across UV seams and animated head turns.
function balanceHead(material, cityLighting) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => previousKey + (cityLighting ? ':turi-hija-head-city-v1' : ':turi-hija-head-v3');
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
       if (gl_FrontFacing) totalEmissiveRadiance += side * lift * vec3(1.20, 0.67, 0.485);

       // A separate island of dark speckles below the rear hairline.
       // These bounds are in bind space. Preserve the original fade above
       // the nape and exclude the ears, front of the neck and beard.
       if (gl_FrontFacing && vTuriRest.z < -0.040 && vTuriRest.y < 1.536) {
         float nape = smoothstep(0.040, 0.069, -vTuriRest.z)
                    * (1.0 - smoothstep(0.058, 0.073, abs(vTuriRest.x)))
                    * (1.0 - smoothstep(1.521, 1.536, vTuriRest.y));
         // Linear colours sampled from the adjoining skin on the same
         // atlas, including the darker collar edge and the hairline.
         vec3 skin = mix(vec3(0.714, 0.281, 0.151), vec3(0.811, 0.353, 0.194),
                         smoothstep(1.482, 1.496, vTuriRest.y));
         skin *= 1.0 - 0.12 * smoothstep(1.506, 1.532, vTuriRest.y);
         float speckle = 1.0 - smoothstep(0.80, 1.04, level / skin.g);
         totalEmissiveRadiance = mix(totalEmissiveRadiance, skin, nape * speckle);
       }`
    );
    if (cityLighting) {
      // Smooth the scan's faceted shading over the cheeks and brow.
      // Blend toward the normal of an ellipsoid fitted to the head in
      // bind space. The skinning pass rotates it with the existing bones.
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
         vec3 headNormal = normalize((position - vec3(0.0, 1.598, -0.006)) * vec3(1.55, 0.68, 1.0));
         float face = smoothstep(0.005, 0.065, position.z);
         objectNormal = normalize(mix(objectNormal, headNormal, 0.31 + 0.46 * face));`
      );
      // Hija stores the entire portrait in the emissive slot over black.
      // Use that same corrected sample in the standard lighting pass. Keep
      // a little of the baked fill so facial details survive deep shadow.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `// Reduce only the sparse highlights above the local range
         // of the moustache and beard. Keep the lips and cheeks clear.
         if (vTuriRest.y < 1.563 && vTuriRest.z > 0.052) {
           float beard = smoothstep(0.052, 0.073, vTuriRest.z)
                       * (1.0 - smoothstep(1.554, 1.563, vTuriRest.y));
           float lip = (1.0 - smoothstep(0.019, 0.028, abs(vTuriRest.x)))
                     * (1.0 - smoothstep(0.005, 0.009, abs(vTuriRest.y - 1.531)));
           float fleck = smoothstep(0.16, 0.31, totalEmissiveRadiance.g);
           totalEmissiveRadiance = mix(totalEmissiveRadiance, min(totalEmissiveRadiance,
             vec3(0.105, 0.065, 0.043)), beard * (1.0 - lip) * fleck);
         }
         float skin = smoothstep(0.045, 0.19, totalEmissiveRadiance.g);
         diffuseColor.rgb = totalEmissiveRadiance * 0.88;
         totalEmissiveRadiance *= 0.145;
         roughnessFactor = mix(0.86, 0.62, skin);
         #include <lights_physical_fragment>`
      );
    }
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

/** Career Turi only. Keep the source GLB and the fallback intact. */
export function prepareTuriPortrait(root, options) {
  const release = prepareHumanMaterials(root, options);
  applyTuriPortraitShaders(root);
  return release;
}

// Only these scenes supply calibrated illumination for the portrait.
// Shared games without matching lights retain the original baked portrait.
export function prepareTiranaPortrait(root, options) {
  const release = prepareHumanMaterials(root, options);
  const maps = applyTuriPortraitShaders(root, true);
  const limit = options?.maxAnisotropy;
  if (!maps || !Number.isFinite(limit) || limit < 9) return release;
  // Only the three owned colour views on Hija. All cloned actors reuse
  // these views. Leave normal maps and shared city actors on their budget.
  const portrait = {maps, limit: Math.min(16, Math.floor(limit))};
  portraitMaps.set(root, portrait);
  setTiranaPortraitDetail(root, options.high);
  return instances => {
    if (portraitMaps.get(root) === portrait) portraitMaps.delete(root);
    release(instances);
  };
}

const portraitMaps = new WeakMap();
export function setTiranaPortraitDetail(root, high) {
  const portrait = portraitMaps.get(root);
  if (!portrait) return;
  const taps = high ? portrait.limit : 8;
  for (const map of portrait.maps) {
    if (map && map.anisotropy !== taps) {
      map.anisotropy = taps;
      map.needsUpdate = true;
    }
  }
}

// Racing prepares the surface once on the source, then clones its materials.
// Restore shader hooks on those clones without duplicating geometry or atlases.
export function applyTuriPortraitShaders(root, cityLighting = false) {
  let head, hands, sleeve;
  root.traverse(mesh => {
    if (mesh.isSkinnedMesh && mesh.material?.name === 'model' &&
        mesh.material.userData.humanSurfacePrepared && mesh.geometry.attributes.position.count === 105634) sleeve = mesh;
    if (mesh.isSkinnedMesh && mesh.material?.name === 'Turi original hands' &&
        mesh.material.userData.humanSurfacePrepared && mesh.geometry.attributes.position.count === 5546) hands = mesh;
    if (mesh.isSkinnedMesh && mesh.material?.name === 'Turi multi-view head' &&
        mesh.material.emissiveMap && mesh.material.userData.humanSurfacePrepared &&
        ((mesh.geometry.attributes.position.count === 130154 && mesh.geometry.index?.count === 288306) ||
         (mesh.geometry.userData?.turiOralSlit === 'c99d2b79-oral-v1' &&
          mesh.geometry.attributes.position.count === 130294 && mesh.geometry.index?.count === 288510))) {
      head = mesh;
      balanceHead(mesh.material, cityLighting);
    }
  });
  // SkeletonUtils.clone creates one Skeleton per mesh. The meshes still
  // share the same ordered bones, which distinguishes a clone from another actor.
  const skeleton = head?.skeleton;
  const sharesRig = mesh => mesh?.skeleton === skeleton || (
    mesh?.skeleton?.bones.length === skeleton.bones.length &&
    skeleton.bones.every((bone, i) => bone === mesh.skeleton.bones[i])
  );
  if (skeleton && sharesRig(hands) && sharesRig(sleeve)) {
    tuckUnderCuffs(hands.material, false);
    tuckUnderCuffs(sleeve.material, true);
    if (cityLighting) return [head.material.emissiveMap, sleeve.material.map, hands.material.map];
  }
}
