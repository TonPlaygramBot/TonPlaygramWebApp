// Apply only to a verified actor before cloning its skeleton. All 15 detailed
// citizens share the same cutout eye and tooth atlases. Drawing them as BLEND
// made the inner faces compete with hair cards when the seat turned. The brow,
// lashes and hair contain real translucent strands and must remain blended.
const citizenFinish = new Map([
  ['Human.low-poly', 0.29],
  ['Human.teeth_base', 0.42],
  ['Human.body', 0.62],
  ['Human.eyebrow001', 0.8]
]);

export function finishCitizenSurfaces(root) {
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const material = mesh.material;
    if (!material?.isMeshStandardMaterial || !material.map) return;
    const roughness = citizenFinish.get(material.name);
    if (roughness === undefined) return;
    if (!material.roughnessMap) material.roughness = roughness;
    if (material.name === 'Human.low-poly' || material.name === 'Human.teeth_base') {
      material.transparent = false;
      material.depthWrite = true;
      material.alphaTest = 0.5;
      material.needsUpdate = true;
    }
  });
}

// The standard opponent uses a different atlas. Keep its authored clothing
// and normal maps, soften metallic beard glare and restore a small eye glint.
export function finishStandardOpponent(material) {
  if (!material?.isMeshStandardMaterial || !material.map ||
      material.roughnessMap || material.metalnessMap) return;
  switch (material.name) {
    case 'Wolf3D_Beard':
      material.metalness = 0;
      material.roughness = 0.74;
      break;
    case 'Wolf3D_Eye':
      material.roughness = 0.32;
      break;
    case 'Wolf3D_Teeth':
      material.roughness = 0.48;
      break;
  }
}
