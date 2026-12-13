import * as THREE from 'three';
import { decodeGeometry } from './shared/cueTableProfile.js';
import profile from './poolRoyaleShowoodSamples.js';
import { POOL_ROYALE_SHOWOOD_PROFILE } from '../../config/poolRoyaleShowoodProfile.js';

function fromBase64(value) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(value);
  const chars = atob(value);
  const bytes = new Uint8Array(chars.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = chars.charCodeAt(i);
  return bytes;
}

// Keep the exact original per-surface local frames. Grounding the supports
// therefore never changes the measured cushion noses or the cloth datum.
export function createShowoodTemplate() {
  if (profile.sha256 !== POOL_ROYALE_SHOWOOD_PROFILE.sha256) throw new Error('Mismatched Showood profiles');
  const root = new THREE.Group();
  root.name = 'Scene';
  const materials = profile.materials.map(({ name, color, roughness }) => {
    const material = new THREE.MeshStandardMaterial({ name, roughness, metalness: 0, side: THREE.DoubleSide });
    if (color) material.color.fromArray(color);
    if (name === 'black_plastic' && typeof document !== 'undefined') {
      const map = new THREE.TextureLoader().load(profile.bevel);
      map.colorSpace = THREE.SRGBColorSpace;
      map.flipY = false;
      map.minFilter = THREE.NearestMipmapLinearFilter;
      material.map = map;
    }
    return material;
  });
  for (const part of profile.parts) {
    const meshes = part.surfaces.map(surface => {
      const geometry = decodeGeometry(fromBase64(surface.path));
      const mesh = new THREE.Mesh(geometry, materials[surface.material]);
      mesh.name = surface.name;
      return mesh;
    });
    const node = meshes.length === 1 ? meshes[0] : new THREE.Group().add(...meshes);
    node.name = part.name;
    if (part.translation) node.position.fromArray(part.translation);
    if (part.rotation) node.quaternion.fromArray(part.rotation);
    if (part.scale) node.scale.fromArray(part.scale);
    root.add(node);
  }
  return root;
}
