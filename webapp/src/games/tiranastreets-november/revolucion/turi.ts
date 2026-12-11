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
  // Blend out the idle clip's over-the-shoulder glance during a toss. Leave
  // the walk and run clips ticking so the feet keep their phase.
  const forward = mixer.clipAction(idle.getClip().clone()).play();
  forward.time = idle.getClip().duration - .34;
  forward.paused = true;
  const upperBody = ['spine1', 'spine2', 'rightarm', 'rightforearm', 'righthand', 'leftarm', 'leftforearm'].map(name => {
    const bone = bones.get(name)!;
    return { bone, base: bone.quaternion.clone(), beforeToss: new THREE.Quaternion() };
  });
  const hand = bones.get('righthand')!;
  function handPosition(out: THREE.Vector3) {
    return hand.localToWorld(out.set(0, .082, .022));
  }
  function reach(side: 'left' | 'right', x: number, y: number, z: number) {
    model.worldToLocal(bones.get(side + 'arm')!.getWorldPosition(point));
    point.x += x;
    point.y += y;
    point.z += z;
    solveHumanoidLimb(model, bones, side, model.localToWorld(point));
  }
  let lift = 0;
  function animate(dt: number, stride: number, rally: boolean, briefing = false, tossAge = -1) {
    // Keep both gaits on the same foot when crossing the sprint threshold.
    const moving = THREE.MathUtils.smoothstep(stride, .025, .23);
    const sprint = THREE.MathUtils.smoothstep(stride, .59, .82);
    const cadence = THREE.MathUtils.lerp(.78, 1.95, stride);
    const toss = THREE.MathUtils.smoothstep(tossAge, 0, .19) * (1 - THREE.MathUtils.smoothstep(tossAge, .56, .96));
    idle.setEffectiveWeight((1 - moving) * (1 - toss));
    forward.setEffectiveWeight((1 - moving) * toss);
    walk.setEffectiveWeight(moving * (1 - sprint)).setEffectiveTimeScale(cadence * walk.getClip().duration);
    run.setEffectiveWeight(sprint).setEffectiveTimeScale(cadence * run.getClip().duration);
    // Restore the authored pose before each mixer sample, including paused frames.
    for (const { bone, base } of upperBody) bone.quaternion.copy(base);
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

    for (const { bone, base } of upperBody) base.copy(bone.quaternion);
    lift = THREE.MathUtils.damp(lift, rally ? 1 : 0, 12, dt);
    if (lift > .001) {
      reach('right', -.24, .46 + .065 * Math.sin(mixer.time * 6), .13);
      for (const { bone, base } of upperBody) bone.quaternion.slerp(base, 1 - lift);
    }
    if (toss > 0) {
      // A playful sweep, with a little extra bounce past the .42 s release.
      for (const { bone, beforeToss } of upperBody) beforeToss.copy(bone.quaternion);
      const sweep = THREE.MathUtils.smoothstep(tossAge, .15, .54);
      const arc = Math.sin(Math.PI * sweep);
      const rebound = THREE.MathUtils.smoothstep(tossAge, .42, .59);
      bones.get('spine1')!.rotateX(.11 - .18 * sweep);
      bones.get('spine2')!.rotateY(.43 * sweep - .13).rotateZ(.11 * arc);
      reach('left', .24 + .09 * arc, -.34 + .11 * arc, .14 - .26 * sweep);
      reach('right', -.14 - .14 * arc, -.35 + .65 * sweep, -.08 + .52 * Math.sin(1.9 * sweep) - .14 * rebound);
      hand.rotateZ(.22 * arc);
      for (const { bone, beforeToss } of upperBody) bone.quaternion.slerp(beforeToss, 1 - toss);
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
  return { group, animate, handPosition, dispose };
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
