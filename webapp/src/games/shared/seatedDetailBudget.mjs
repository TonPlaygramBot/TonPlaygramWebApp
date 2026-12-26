import { ARENA_CIVILIAN_LIMITS as limits } from '../../config/arenaCivilianCharacters.mjs';

// Pass only the game's admitted, contact-tested profiles, in seat order.
// Never cycle a short roster, substitute Turi, or spend a second reservation
// on an alias of a source already in use.
export function planSeatedDetails(profiles, count) {
  if (!Number.isInteger(count) || count < 1 || count > 3) return [];
  const plan = [];
  for (const p of profiles) {
    if (p?.assetRole !== 'civilian' || !p.sha256 ||
        !(p.bytes > 0 && p.bytes <= limits.bytes && p.draws <= limits.draws &&
          p.triangles <= limits.triangles && p.decodedMipMiB <= limits.decodedMipMiB) ||
        plan.some(c => c.id === p.id || c.url === p.url || c.sha256 === p.sha256)) continue;
    plan.push(p);
    if (plan.length === count) return plan;
  }
  return [];
}

// Run sequentially, after verifying the decoded rig and before cloning or
// uploading its maps. Only scene-owned sources are eligible for resizing.
// Charge each actor an equal share of the single original mip budget.
export async function compactSeatedTextures(root, count) {
  if (!Number.isInteger(count) || count < 1 || count > 3) throw Error('Invalid seat count');
  if (count === 1) return;
  const images = new Map();
  root.traverse(node => {
    if (!node.isMesh) return;
    for (const material of [node.material].flat()) {
      for (const t of Object.values(material)) {
        if (!t?.isTexture) continue;
        if (!images.has(t.image)) images.set(t.image, new Set());
        images.get(t.image).add(t);
      }
    }
  });
  const budget = limits.decodedMipMiB * 1024 ** 2 / count;
  let bytes = 0;
  for (const [image, textures] of images) {
    const width = Math.max(1, Math.floor(image.width / 2));
    const height = Math.max(1, Math.floor(image.height / 2));
    bytes += Math.ceil(width * height * 4 * 4 / 3) * textures.size;
    if (!Number.isFinite(bytes) || bytes > budget) throw Error('Seated texture budget exceeded');
    const reduced = await createImageBitmap(image, {
      resizeWidth: width, resizeHeight: height, resizeQuality: 'high', premultiplyAlpha: 'none'
    });
    if (reduced.width !== width || reduced.height !== height) {
      reduced.close();
      throw Error('Texture resize unavailable');
    }
    for (const t of textures) {
      t.image = reduced;
      t.needsUpdate = true;
    }
    image.close?.();
  }
}
