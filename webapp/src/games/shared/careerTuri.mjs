import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { prepareTuriPortrait } from '../tiranastreets-november/turiPortrait.mjs';
import { prepareTuriWardrobe, selectedTuriOutfit } from '../tiranastreets-november/turiWardrobe.mjs';

// Hija requires EXT_meshopt_compression. Keep the game's loading manager,
// transfer queue and any existing codecs when adding this decoder.
export function configureTuriLoader(loader) {
  loader.setMeshoptDecoder?.(MeshoptDecoder);
  return loader;
}

// Prepare the final material owner. Skeleton clones can share these materials,
// but Three's Material.clone() discards the portrait and wardrobe shader hooks.
// Cached templates can return after a wardrobe change in another game.
const prepared = new WeakSet();
export function prepareCareerTuri(root, maxAnisotropy) {
  if (!prepared.has(root)) {
    prepareTuriPortrait(root, {maxAnisotropy});
    prepared.add(root);
  }
  prepareTuriWardrobe(root, selectedTuriOutfit());
  return root;
}
