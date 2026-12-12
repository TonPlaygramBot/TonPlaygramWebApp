import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ORIGINAL_TURI_URL, selectedPlayerUrl } from '../playerCatalog.mjs';
import { discardPlayerModelBytes, loadPlayerModelBytes } from '../playerModelBytes.mjs';
import { humanoidBones, normalizePlayableHuman, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { prepareHumanMaterials } from '../street-career/humanMaterials.mjs';
import { prepareTuriWardrobe, selectedTuriOutfit } from '../turiWardrobe.mjs';
import { disposeWeaponResources as disposeModel } from '../weaponModelResources';
import { createGearModels } from './gearModels';
import { createCheerBat } from './cheerBat';
import { cheerDuration, cheerPulse } from './cheer.mjs';
import { artDuration, festivalFrame } from './artActions.mjs';
import { createFestivalSign } from './festivalSign';
import { createSlipPose, slipWeight } from './slipPose';

// Fit in normalized bind space, before the first animation sample. attach()
// preserves the fit across the authored rig's bone rotations and root scale.
function attachGear(model: THREE.Group, bones: Map<string, THREE.Bone>, original: boolean) {
  const gear = createGearModels(original);
  // The pickups have their own transforms. Turi owns the shared materials
  // and geometry, including the lens texture, for the entire street scene.
  const displayModels = {
    mask: gear.mask.clone(), goggles: gear.goggles.clone(),
    helmet: gear.helmet.clone(), vest: gear.vest.clone(), motorbike: gear.motorbike.clone()
  };
  const head = bones.get('head')!;
  function fit(item: THREE.Group, bone: THREE.Bone, y: number, z: number) {
    item.visible = false;
    item.position.set(0, y, z);
    model.add(item);
    bone.attach(item);
  }
  // The original GLB has a narrower head and a taller, leaner torso.
  if (original) {
    gear.mask.scale.set(.91, .91, 1.04);
    gear.goggles.scale.set(.91, 1, .93);
    gear.helmet.scale.set(.92, 1, .94);
    gear.motorbike.scale.set(.94, .96, .96);
    gear.vest.scale.set(.97, 1.1, .94);
  } else {
    gear.mask.scale.set(.94, 1, 1.065);
    gear.goggles.scale.set(.97, 1, 1.025);
    gear.motorbike.scale.y = .98;
    gear.vest.scale.y = 1.07;
  }
  fit(gear.mask, head, original ? 1.584 : 1.567, .022);
  fit(gear.goggles, head, original ? 1.658 : 1.648, .006);
  fit(gear.helmet, head, original ? 1.769 : 1.757, .003);
  gear.motorbike.rotation.x = -.09;
  fit(gear.motorbike, head, original ? 1.677 : 1.663, .003);
  gear.vest.rotation.x = original ? -.11 : -.09;
  fit(gear.vest, bones.get('spine1')!, original ? 1.306 : 1.278, original ? -.037 : -.012);
  function wear(equipped: Record<keyof typeof gear, boolean>) {
    gear.motorbike.visible = equipped.motorbike;
    gear.mask.visible = equipped.mask && !equipped.motorbike;
    gear.goggles.visible = equipped.goggles && !equipped.motorbike;
    gear.helmet.visible = equipped.helmet && !equipped.motorbike;
    gear.vest.visible = equipped.vest;
  }
  return { wear, displayModels };
}

function player(gltf: GLTF, original: boolean) {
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
  const upperBody = ['neck', 'spine1', 'spine2', 'rightarm', 'rightforearm', 'righthand', 'leftarm', 'leftforearm', 'lefthand'].map(name => {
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
  const inflatable = createCheerBat();
  const sign = createFestivalSign();
  const balance = createSlipPose(model, bones);
  const leftPalm = new THREE.Vector3(), rightPalm = new THREE.Vector3();
  const along = new THREE.Vector3(), forwardAxis = new THREE.Vector3(0, 0, 1);
  const shoulders = new THREE.Vector3();
  const head = bones.get('head')!;
  const headScale = head.scale.clone();
  const wrists = [bones.get('lefthand')!, hand];
  const knuckles = [bones.get('lefthandmiddle1')!, bones.get('righthandmiddle1')!];
  const tilt = new THREE.Quaternion(), parent = new THREE.Quaternion();
  const pitch = new THREE.Vector3(1, 0, 0);
  function festivalPosition(out: THREE.Vector3) {
    return sign.group.localToWorld(out.set(0, 0, .72));
  }
  // Cache a face-relative anchor and the relaxed hand shapes from the bind
  // pose. Both Turi rigs use the same aliases but differ in build and height.
  const eyeCover = head.worldToLocal(model.localToWorld(new THREE.Vector3(-.088, original ? 1.699 : 1.687, .17)));
  const fingers = [...bones].filter(([key]) => /hand(thumb|index|middle|ring|pinky)[123]$/.test(key))
    .map(([, bone]) => ({ bone, open: bone.quaternion.clone(), base: new THREE.Quaternion() }));
  const up = new THREE.Vector3(0, 1, 0);
  const palm = new THREE.Quaternion();
  let opening = false;
  function reaction(weight: number, surrender: number) {
    const guard = 1 - surrender;
    const breath = Math.sin(mixer.time * 3.7);
    bones.get('spine1')!.rotateX(.18 * guard).rotateZ(guard * (.068 + .023 * breath));
    bones.get('spine2')!.rotateX(.12 * guard).rotateY(-.10 * guard);
    bones.get('neck')!.rotateX(.16 * guard + .04 * surrender);
    // Follow the lowered head, then open both arms as the torso straightens.
    model.worldToLocal(head.localToWorld(rightPalm.copy(eyeCover)));
    model.worldToLocal(bones.get('rightarm')!.getWorldPosition(point));
    point.add(leftPalm.set(-.188, .31 + .009 * breath, .14));
    point.lerp(rightPalm, guard);
    // Sweep clear of the temples and any headgear as the hand turns.
    point.z += .085 * Math.sin(Math.PI * surrender);
    solveHumanoidLimb(model, bones, 'right', model.localToWorld(point));
    reach('left', .196 + .069 * guard, .329 - .64 * guard - .012 * breath, .147 + .069 * guard);
    // Express palms in the model frame so the walk clip cannot twist them
    // backwards. Let the free hand hang naturally until it begins to rise.
    model.getWorldQuaternion(tilt);
    for (const [i, wrist] of wrists.entries()) {
      palm.setFromAxisAngle(forwardAxis, i ? .14 - 1.35 * guard : -.12);
      palm.multiply(parent.setFromAxisAngle(up, (i ? 1 - 2 * guard : -1) * Math.PI / 2));
      palm.premultiply(tilt).premultiply(wrist.parent!.getWorldQuaternion(parent).invert());
      wrist.quaternion.slerp(palm, i ? 1 : surrender);
    }
    for (const { bone, base } of upperBody) bone.quaternion.slerp(base, 1 - weight);
    opening = surrender > 0;
    if (opening) for (const { bone, open, base } of fingers) {
      base.copy(bone.quaternion);
      bone.quaternion.slerp(open, surrender);
    }
  }

  let lift = 0;
  function animate(dt: number, stride: number, rally: boolean, briefing = false, tossAge = -1, cheerAge = -1, showAge = -1, reduced = false, slipAge = -1, firstPerson = false, risk = 0) {
    // Keep both gaits on the same foot when crossing the sprint threshold.
    const slip = reduced ? 0 : slipWeight(slipAge);
    const moving = THREE.MathUtils.smoothstep(stride, .025, .23) * (1 - slip);
    const sprint = THREE.MathUtils.smoothstep(stride, .59, .82);
    const cadence = THREE.MathUtils.lerp(.78, 1.95, stride);
    inflatable.visible = cheerAge >= 0 && cheerAge < cheerDuration;
    const raise = inflatable.visible ? THREE.MathUtils.smoothstep(cheerAge, 0, .21)
      * (1 - THREE.MathUtils.smoothstep(cheerAge, cheerDuration - .27, cheerDuration)) : 0;
    const toss = inflatable.visible ? 0 : THREE.MathUtils.smoothstep(tossAge, 0, .19) * (1 - THREE.MathUtils.smoothstep(tossAge, .56, .96));
    const pose = THREE.MathUtils.smoothstep(Math.min(showAge, artDuration('fireworks') - showAge), 0, .13);
    const responding = !reduced && !briefing && !firstPerson && !rally && cheerAge < 0
      && slipAge < 0 && showAge < 0 && tossAge < 0;
    const guard = responding ? THREE.MathUtils.smoothstep(risk, .30, .5) : 0;
    const faceAhead = Math.max(raise, toss, pose, slip, guard);
    idle.setEffectiveWeight((1 - moving) * (1 - faceAhead));
    forward.setEffectiveWeight((1 - moving) * faceAhead);
    walk.setEffectiveWeight(moving * (1 - sprint)).setEffectiveTimeScale(cadence * walk.getClip().duration);
    run.setEffectiveWeight(sprint).setEffectiveTimeScale(cadence * run.getClip().duration);
    // Restore the authored pose before each mixer sample, including paused frames.
    balance.restore();
    if (opening) {
      for (const { bone, base } of fingers) bone.quaternion.copy(base);
      opening = false;
    }
    head.scale.copy(headScale);
    for (const { bone, base } of upperBody) bone.quaternion.copy(base);
    // The full idle turns to look behind him. Loop the forward-facing end of
    // the clip for the portrait, then restore the full clip as play begins.
    idle.paused = briefing;
    if (briefing) idle.time = idle.getClip().duration - .34 + .33 * Math.cos(mixer.time * 1.65);
    mixer.update(dt);
    // All headwear is attached to this bone. Keep it behind the near plane
    // in eye view, while retaining the same animated arms, clothes and hands.
    if (firstPerson) head.scale.setScalar(.0001);

    // Preserve the clip's vertical movement. The campaign owns horizontal travel.
    model.worldToLocal(hips.getWorldPosition(point));
    point.x = origin.x;
    point.z = origin.z;
    hips.position.copy(hips.parent!.worldToLocal(model.localToWorld(point)));

    for (const { bone, base } of upperBody) base.copy(bone.quaternion);
    lift = THREE.MathUtils.damp(lift, rally ? 1 : 0, 12, dt);
    const raised = pose > 0 ? 0 : Math.max(lift, raise);
    if (slip > 0) {
      const { open, brace, rise } = balance.apply(slipAge, slip);
      // Reach outward for balance unless the hands already have a task.
      const balanceWeight = slip * (1 - Math.max(raised, toss, pose));
      if (balanceWeight > .001) {
        reach('left', .34 - .07 * open - .17 * brace, -.18 + .33 * open - .61 * brace, .22 - .74 * open + .24 * brace);
        reach('right', -.33 - .10 * open, -.20 + .29 * open + .1 * rise, .14 + .29 * open + .24 * rise);
        for (const { bone, base } of upperBody) bone.quaternion.slerp(base, 1 - balanceWeight);
      }
    }
    if (raised > .001) {
      const wave = .46 + .065 * Math.sin(mixer.time * 6);
      const bounce = .335 + .115 * cheerPulse(cheerAge);
      reach('right', -.24, THREE.MathUtils.lerp(wave, bounce, raise), .13);
      for (const { bone, base } of upperBody) bone.quaternion.slerp(base, 1 - raised);
    }
    if (inflatable.visible) {
      // Follow the palm, keeping the print upright as the wrist rolls.
      model.worldToLocal(handPosition(inflatable.position));
      inflatable.rotation.z = .095 + .025 * Math.sin(cheerAge * Math.PI * 2);
      inflatable.scale.setScalar(raise);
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
      if (firstPerson) {
        // Display the artwork in the open palm before it leaves the frame.
        reach('right', .142 + .05 * sweep, -.1 + .16 * arc - .17 * rebound, .46 + .1 * sweep);
      } else {
        reach('right', -.14 - .14 * arc, -.35 + .65 * sweep, -.08 + .52 * Math.sin(1.9 * sweep) - .14 * rebound);
      }
      hand.rotateZ(.22 * arc);
      for (const { bone, beforeToss } of upperBody) bone.quaternion.slerp(beforeToss, 1 - toss);
    }
    if (guard > 0 && raised < .001) reaction(guard, THREE.MathUtils.smoothstep(risk, .75, .96));
    sign.group.visible = false;
    if (pose > 0) {
      const panel = festivalFrame(showAge, reduced);
      const beat = panel.glow;
      const sway = reduced ? 0 : .018 * Math.sin(showAge * 4) * panel.lift;
      // Lean gently into the rhythm, with both arms following the same
      // shoulder midpoint through the walk and run cycles.
      bones.get('spine1')!.rotateX(.06 + beat * .025);
      bones.get('spine2')!.rotateY(.16 * panel.lift + sway);
      model.worldToLocal(bones.get('leftarm')!.getWorldPosition(shoulders));
      model.worldToLocal(bones.get('rightarm')!.getWorldPosition(point));
      shoulders.lerp(point, .5);
      shoulders.y -= .39 - .127 * panel.lift - beat * .019;
      if (firstPerson) shoulders.y += .12;
      point.copy(shoulders).add(leftPalm.set((firstPerson ? .04 : .063) + sway, .032 + sway, firstPerson ? .52 : .45));
      solveHumanoidLimb(model, bones, 'left', model.localToWorld(point));
      point.copy(shoulders).add(rightPalm.set(-.203 + sway, -.004, firstPerson ? .245 : .177));
      solveHumanoidLimb(model, bones, 'right', model.localToWorld(point));
      // Counter the forward wrist roll of the authored run while carrying.
      pitch.set(1, 0, 0).transformDirection(model.matrixWorld);
      for (const [i, wrist] of wrists.entries()) {
        wrist.getWorldQuaternion(tilt);
        tilt.premultiply(parent.setFromAxisAngle(pitch, i ? .09 : -.29));
        wrist.quaternion.copy(wrist.parent!.getWorldQuaternion(parent).invert().multiply(tilt));
      }
      for (const { bone, base } of upperBody) bone.quaternion.slerp(base, 1 - pose);
      if (panel.reveal > 0) {
        model.worldToLocal(knuckles[0].getWorldPosition(leftPalm));
        model.worldToLocal(knuckles[1].getWorldPosition(rightPalm));
        leftPalm.y += .029;
        rightPalm.y += .022;
        along.subVectors(leftPalm, rightPalm);
        const wand = sign.group;
        wand.visible = true;
        wand.position.copy(rightPalm);
        wand.scale.set(panel.reveal, panel.reveal, .38 + .62 * panel.reveal);
        wand.quaternion.setFromUnitVectors(forwardAxis, along.normalize());
        sign.update(panel.lit, beat, reduced);
      }
    }
  }

  const release = prepareHumanMaterials(model);
  prepareTuriWardrobe(model, selectedTuriOutfit());
  const { wear, displayModels } = attachGear(model, bones, original);
  model.add(inflatable, sign.group);
  animate(0, 0, false);
  function dispose() {
    group.removeFromParent();
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    release();
    disposeModel([model]);
  }
  return { group, animate, handPosition, festivalPosition, wear, displayModels, dispose };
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
      return player(gltf, url === ORIGINAL_TURI_URL);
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
