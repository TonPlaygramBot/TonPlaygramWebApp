import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ORIGINAL_TURI_URL, selectedPlayerUrl } from '../playerCatalog.mjs';
import { discardPlayerModelBytes, loadPlayerModelBytes } from '../playerModelBytes.mjs';
import { humanoidBones, normalizePlayableHuman, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { prepareHumanMaterials } from '../street-career/humanMaterials.mjs';
import { prepareTuriWardrobe, selectedTuriOutfit } from '../turiWardrobe.mjs';
import { disposeWeaponResources as disposeModel } from '../weaponModelResources';

function player(gltf: GLTF) {
  const model = normalizePlayableHuman(gltf.scene);
  const group = new THREE.Group();
  // Turi's authored forward is +Z. The outer group follows the march along -Z.
  model.rotation.y = Math.PI;
  group.add(model);
  const bones = humanoidBones(model);
  const hips = bones.get('hips')!;
  const origin = model.worldToLocal(hips.getWorldPosition(new THREE.Vector3()));
  const point = new THREE.Vector3();
  const mixer = new THREE.AnimationMixer(model);
  const [idle, walk, run] = ['Idle', 'Walk', 'Run'].map(name => {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name);
    if (!clip) throw Error(`Missing Turi animation: ${name}`);
    return mixer.clipAction(clip).play();
  });
  const raisedArm = ['rightarm', 'rightforearm'].map(name => {
    const bone = bones.get(name)!;
    return { bone, base: bone.quaternion.clone() };
  });
  let lift = 0;
  function animate(dt: number, stride: number, rally: boolean, briefing = false) {
    // Keep both gaits on the same foot when crossing the sprint threshold.
    const moving = THREE.MathUtils.smoothstep(stride, .025, .23);
    const sprint = THREE.MathUtils.smoothstep(stride, .59, .82);
    const cadence = THREE.MathUtils.lerp(.78, 1.95, stride);
    idle.setEffectiveWeight(1 - moving);
    walk.setEffectiveWeight(moving * (1 - sprint)).setEffectiveTimeScale(cadence * walk.getClip().duration);
    run.setEffectiveWeight(sprint).setEffectiveTimeScale(cadence * run.getClip().duration);
    // Restore the authored pose before each mixer sample, including paused frames.
    for (const { bone, base } of raisedArm) bone.quaternion.copy(base);
    // The full idle turns to look behind him. Loop the forward-facing end of
    // the clip for the portrait, then restore the full clip as play begins.
    idle.paused = briefing;
    if (briefing) idle.time = idle.getClip().duration - .34 + .33 * Math.cos(mixer.time * 1.65);
    mixer.update(dt);

    // Preserve the clip's vertical movement. The campaign owns horizontal travel.
    model.worldToLocal(hips.getWorldPosition(point));
    point.x = origin.x;
    point.z = origin.z;
    hips.position.copy(hips.parent!.worldToLocal(model.localToWorld(point)));

    for (const { bone, base } of raisedArm) base.copy(bone.quaternion);
    lift = THREE.MathUtils.damp(lift, rally ? 1 : 0, 12, dt);
    if (lift > .001) {
      // Follow the shoulder as the idle clip turns Turi's torso.
      model.worldToLocal(raisedArm[0].bone.getWorldPosition(point));
      point.x -= .24;
      point.y += .46 + .065 * Math.sin(mixer.time * 6);
      point.z += .13;
      solveHumanoidLimb(model, bones, 'right', model.localToWorld(point));
      for (const { bone, base } of raisedArm) bone.quaternion.slerp(base, 1 - lift);
    }
  }

  animate(0, 0, false);
  const release = prepareHumanMaterials(model);
  prepareTuriWardrobe(model, selectedTuriOutfit());
  function dispose() {
    group.removeFromParent();
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    release();
    disposeModel([model]);
  }
  return { group, animate, dispose };
}

// Same Turi selection, fallback and byte cache as Street Career. Both GLBs embed
// their own maps and clips. Only the Tirana 27 version needs Meshopt decoding.
export async function loadTuri(signal?: AbortSignal) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const selected = selectedPlayerUrl();
  async function load(url: string) {
    let gltf: GLTF | undefined;
    try {
      const bytes = await loadPlayerModelBytes(url, { signal });
      gltf = await loader.parseAsync(bytes, new URL('.', new URL(url, window.location.href)).href);
      signal?.throwIfAborted();
      return player(gltf);
    } catch (error) {
      if (gltf) disposeModel([gltf.scene]);
      if (!signal?.aborted) discardPlayerModelBytes(url);
      throw error;
    }
  }
  try {
    return await load(selected);
  } catch (error) {
    if (signal?.aborted || selected === ORIGINAL_TURI_URL) throw error;
    return load(ORIGINAL_TURI_URL);
  }
}
