import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ORIGINAL_TURI_URL, selectedPlayerUrl } from '../../games/tiranastreets-november/playerCatalog.mjs';
import { discardPlayerModelBytes, loadPlayerModelBytes } from '../../games/tiranastreets-november/playerModelBytes.mjs';
import { normalizePlayableHuman } from '../../games/tiranastreets-november/street-career/humanoidRig.mjs';
import { prepareHumanMaterials } from '../../games/tiranastreets-november/street-career/humanMaterials.mjs';
import { prepareTuriWardrobe, selectedTuriOutfit } from '../../games/tiranastreets-november/turiWardrobe.mjs';
import { disposeWeaponResources as disposeModel } from '../../games/tiranastreets-november/weaponModelResources';

// Share the byte cache and outfit with Tirana 27. The player in this scene
// owns a private skeleton, textures and mixer, even during a route change.
export async function loadRangeTuri(signal: AbortSignal) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  async function load(url: string) {
    let gltf: GLTF | undefined;
    let releaseSurface: (() => void) | undefined;
    try {
      const bytes = await loadPlayerModelBytes(url, { signal });
      gltf = await loader.parseAsync(bytes, new URL('.', new URL(url, window.location.href)).href);
      signal.throwIfAborted();
      const model = normalizePlayableHuman(gltf.scene);
      model.name = 'Turi';
      model.rotation.y = Math.PI;
      const idle = THREE.AnimationClip.findByName(gltf.animations, 'Idle');
      if (!idle) throw new Error('Missing Turi idle animation');
      releaseSurface = prepareHumanMaterials(model);
      prepareTuriWardrobe(model, selectedTuriOutfit());
      model.traverse((part: THREE.Object3D) => {
        if (part instanceof THREE.Mesh) part.castShadow = part.receiveShadow = true;
      });
      const mixer = new THREE.AnimationMixer(model);
      mixer.clipAction(idle).play();
      mixer.update(0);
      return {
        model, mixer,
        dispose() {
          model.removeFromParent();
          mixer.stopAllAction();
          mixer.uncacheRoot(model);
          releaseSurface?.();
          disposeModel([model]);
        }
      };
    } catch (error) {
      releaseSurface?.();
      if (gltf) disposeModel([gltf.scene]);
      if (!signal.aborted) discardPlayerModelBytes(url);
      throw error;
    }
  }
  const selected = selectedPlayerUrl();
  try {
    return await load(selected);
  } catch (error) {
    if (signal.aborted || selected === ORIGINAL_TURI_URL) throw error;
    return load(ORIGINAL_TURI_URL);
  }
}
