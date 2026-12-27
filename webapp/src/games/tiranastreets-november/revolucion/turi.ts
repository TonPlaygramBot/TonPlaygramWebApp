import { driverPose } from '../../kartroyale/driverPose.mjs';
import { solveHumanoidGrip, mapTuriHandAnatomy, calibrateHumanoidFist, poseHumanoidFist, correctTuriWalkFingers } from '../street-career/humanoidHands.mjs';
import { createTuriCarry } from './turiCarry';
import { createArcadePose } from './arcadePose';
import { streetPose } from './ensemblePose.mjs';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ORIGINAL_TURI_URL, selectedPlayerUrl } from '../playerCatalog.mjs';
import { discardPlayerModelBytes, loadPlayerModelBytes } from '../playerModelBytes.mjs';
import { humanoidBones, normalizePlayableHuman, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { prepareTiranaPortrait } from '../turiPortrait.mjs';
import { createTuriPosture } from '../street-career/turiPosture.mjs';
import { prepareTuriWardrobe, selectedTuriOutfit } from '../turiWardrobe.mjs';
import { disposeWeaponResources as disposeModel } from '../weaponModelResources';
import { createGearModels } from './gearModels';
import { createCheerBat } from './cheerBat';
import { cheerDuration, cheerPulse } from './cheer.mjs';
import { artDuration, festivalFrame, releaseTime } from './artActions.mjs';
import { createFestivalSign } from './festivalSign';
import { createStarSouvenir } from './starSouvenir';
import { slingDuration } from './neon.mjs';
import { createSlipPose, slipWeight } from './slipPose';
import { createTuriGait, createTuriBrace } from './turiGait';
import type { createResponse } from './playerResponse.mjs';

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
  function wear(equipped: Record<keyof typeof gear, boolean>, rinsing=false) {
    // Full-face motorbike shell owns the complete head silhouette while worn.
    // Keep equipment state intact so selected accessories are restored visually
    // when the shell is no longer equipped. The vest is never affected.
    const fullFace = equipped.motorbike === true;
    gear.vest.visible = equipped.vest;
    gear.motorbike.visible = fullFace;
    gear.mask.visible = false;
    gear.goggles.visible = false;
    gear.helmet.visible = false;
    if (!fullFace) {
      gear.mask.visible = equipped.mask;
      gear.goggles.visible = !rinsing && equipped.goggles;
      gear.helmet.visible = equipped.helmet;
    }
  }
  return { wear, displayModels };
}

// The main Turi skin has separate cuffs and hands. A knitted festival
// wristband bridges the join when his wrist turns towards the camera.
function souvenirCuff() {
  const profile = [
    [.018,.012], [.038,.012], [.041,.01], [.042,.006], [.042,.004], [.042,0],
    [.042,-.002], [.043,-.028], [.045,-.046], [.045,-.048], [.045,-.052],
    [.045,-.054], [.046,-.063], [.044,-.068], [.04,-.078], [.018,-.079]
  ];
  const geometry = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 32);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  const knit = new THREE.Color(0x24222a), trim = new THREE.Color(0x96252a);
  for (let i = 0; i < colors.length / 3; i++) {
    const row = i % profile.length;
    (row === 4 || row === 5 || row === 9 || row === 10 ? trim : knit).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .87, side: THREE.DoubleSide }));
}

// City karts use Racing's +Z seat sockets. Pose the same skeleton that Turi
// walks with, so clothing, headgear and the original face follow every ride.
export type KartSeat = { body: THREE.Object3D; yaw: number; steer: number; speed: number; time: number };
export function createKartSeat(model: THREE.Group, bones: Map<string, THREE.Bone>, gripLift = 0) {
  const hands = mapTuriHandAnatomy(bones);
  calibrateHumanoidFist(hands, 'left');
  calibrateHumanoidFist(hands, 'right');
  const rest = [...bones.values()].map(bone => ({ bone, rotation: bone.quaternion.clone(), saved: new THREE.Quaternion() }));
  const hips = bones.get('hips')!, base = new THREE.Vector3();
  const point = new THREE.Vector3(), normal = new THREE.Vector3(), tangent = new THREE.Vector3();
  const sides = [['left','l',1], ['right','r',-1]] as const;
  let posed = false;
  function restore() {
    if (!posed) return;
    for (const row of rest) row.bone.quaternion.copy(row.saved);
    hips.position.copy(base);
    posed = false;
  }
  // Keep the idle breathing sample, but support both heels on the mattress
  // through the whole lift, irrespective of the preceding fall or stride.
  function restOnCot(group: THREE.Group) {
    restore();
    for (const {bone,saved} of rest) saved.copy(bone.quaternion);
    base.copy(hips.position);
    posed=true;
    for (const [side,,sign] of sides) {
      group.localToWorld(point.set(-sign*.102,.08,.047));
      solveHumanoidLimb(model,bones,side,point,true);
    }
  }
  function apply(seat: KartSeat, calm: boolean) {
    restore();
    for (const {bone, rotation, saved} of rest) {
      saved.copy(bone.quaternion);
      bone.quaternion.copy(rotation);
    }
    posed = true;
    base.copy(hips.position);
    const { body, steer, speed } = seat;
    const pose = driverPose(steer, 0, -steer, speed, seat.time, calm);
    body.localToWorld(point.set(pose.lean * .5, .545 + pose.breath, -.25));
    hips.position.copy(hips.parent!.worldToLocal(point));
    bones.get('head')!.rotateY(pose.headYaw);
    tangent.set(0,0,1).transformDirection(body.matrixWorld);
    for (const [side,key,sign] of sides) {
      normal.set(-sign*Math.cos(pose.wheelAngle),-sign*Math.sin(pose.wheelAngle),0).transformDirection(body.matrixWorld);
      point.set(...pose.arms[key].hand);
      point.y += gripLift;
      body.localToWorld(point);
      solveHumanoidGrip(model,hands,side,point,tangent,normal,.95);
      body.localToWorld(point.set(...pose.legs[key].ankle));
      solveHumanoidLimb(model,bones,side,point,true);
    }
  }
  return { restore, apply, hands, restOnCot };
}

function player(gltf: GLTF, original: boolean) {
  const model = normalizePlayableHuman(gltf.scene);
  const posture = createTuriPosture(model);
  const group = new THREE.Group();
  // Turi's authored forward is +Z. The outer group follows the march along -Z.
  model.rotation.y = Math.PI;
  group.add(model);
  const bones = humanoidBones(model);
  const hips = bones.get('hips')!;
  const seatPose = createKartSeat(model, bones);
  let riding: KartSeat | null = null;
  function drive(seat: KartSeat | null) { riding = seat; }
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
  const gait = createTuriGait(walk, run, model);
  const brace = createTuriBrace(model, bones);
  forward.time = idle.getClip().duration - .34;
  forward.paused = true;
  const upperBody = ['neck', 'spine1', 'spine2', 'rightarm', 'rightforearm', 'righthand', 'leftarm', 'leftforearm', 'lefthand'].map(name => {
    const bone = bones.get(name)!;
    return { bone, base: bone.quaternion.clone(), beforeToss: new THREE.Quaternion() };
  });
  const hand = bones.get('righthand')!;
  // The hands have a separate skin. Three caches its bounds while both
  // hands hang at Turi’s sides in the briefing, then culls the raised hand
  // in eye view. The player is always in frame when the group is visible.
  model.traverse(part => {
    if (part instanceof THREE.SkinnedMesh) part.frustumCulled = false;
  });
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
  const souvenir = createStarSouvenir();
  const band = souvenirCuff(), cuffs = [band, band.clone()];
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
  let posingFingers = false;
  function reaction(weight: number, surrender: number, cough = 0) {
    const guard = 1 - surrender;
    const breath = Math.sin(mixer.time * 3.7);
    bones.get('spine1')!.rotateX(.18 * guard).rotateZ(guard * (.068 + .023 * breath));
    bones.get('spine2')!.rotateX(.12 * guard).rotateY(-.10 * guard);
    bones.get('neck')!.rotateX(.16 * guard + .04 * surrender + .12 * cough);
    // Follow the lowered head, then open both arms as the torso straightens.
    model.worldToLocal(head.localToWorld(rightPalm.copy(eyeCover)));
    // The mist reaction brings the wrist lower than the eye reaction.
    // Work in normalized model space so both existing skins keep clearance.
    rightPalm.y -= .145 * cough;
    rightPalm.z += .045 * cough;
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
    posingFingers = surrender > 0;
    if (posingFingers) for (const { bone, open, base } of fingers) {
      base.copy(bone.quaternion);
      bone.quaternion.slerp(open, surrender);
    }
  }

  // Sample both closed hands from the same bind-space hinges as Career.
  // Only the souvenir gesture opens the index finger to tap the pendant.
  const fingerRest = new Map(fingers.map(({bone, open}) => [bone, open] as const));
  const { hands } = seatPose;
  const rightDigits = fingers.filter(({bone}) => bone.parent === hand || bone.parent?.parent === hand ||
    bone.parent?.parent?.parent === hand);
  // Set the palm frame independently of the walk/run wrist roll. Keep the
  // mixer's finger sample so a held frame never curls a digit a second time.
  const normal = new THREE.Vector3(), direction = new THREE.Vector3();
  const wristRest = hand.quaternion.clone().invert();
  const arm = bones.get('rightarm')!, elbow = bones.get('rightforearm')!;
  const upperRest = arm.quaternion.clone(), lowerRest = elbow.quaternion.clone();
  const roll = new THREE.Quaternion(), axis = hand.position.clone().normalize();
  function grip(weight: number, closure: number) {
    model.localToWorld(point);
    direction.transformDirection(model.matrixWorld);
    normal.transformDirection(model.matrixWorld);
    // The arm can travel past vertical. A fixed seed keeps the IK twist
    // independent of which arm was swinging forward on the running clip.
    arm.quaternion.copy(upperRest);
    elbow.quaternion.copy(lowerRest);
    solveHumanoidGrip(model,hands,'right',point,direction,normal,0);
    // Pronation belongs on the forearm. Project the desired rotation onto
    // the elbow-to-wrist axis, then counter it at the wrist to keep contact.
    roll.multiplyQuaternions(hand.quaternion,wristRest);
    const twist = roll.x*axis.x + roll.y*axis.y + roll.z*axis.z;
    roll.set(axis.x*twist,axis.y*twist,axis.z*twist,roll.w).normalize();
    elbow.quaternion.multiply(roll);
    hand.quaternion.premultiply(roll.invert());
    if (!posingFingers) for (const { bone, base } of fingers) base.copy(bone.quaternion);
    posingFingers = true;
    for (const {bone,open} of rightDigits) {
      palm.copy(open).slerp(curled.get(bone)!,closure);
      bone.quaternion.slerp(palm,weight);
    }
  }
  const pointer = new Set([1,2,3].map(i => hands.get('righthandindex' + i)));
  for (const side of ['left', 'right'] as const) poseHumanoidFist(model, hands, side, 1, fingerRest);
  const curled = new Map<THREE.Bone, THREE.Quaternion>();
  for (const {bone, open} of fingers) {
    curled.set(bone, bone.quaternion.clone());
    bone.quaternion.copy(open);
  }
  model.updateMatrixWorld(true);
  const handFrame = new THREE.Quaternion().setFromAxisAngle(forwardAxis, -.43)
    .multiply(new THREE.Quaternion(0, Math.SQRT1_2, Math.SQRT1_2, 0));
  const gripFrame = handFrame.clone().invert();
  const fingertip = hands.get('righthandindex4') ?? hands.get('righthandindex3')!;
  const touchFrame = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.21,.88,.06,'YXZ'))
    .multiply(new THREE.Quaternion(0, Math.SQRT1_2, Math.SQRT1_2, 0));
  const wristScale = new THREE.Vector3();
  const leftHand = wrists[0];
  const forearms = [bones.get('leftforearm')!, bones.get('rightforearm')!];
  const ornament = souvenir.group;
  function present(age: number, weight: number, first: boolean, tall: boolean, look: number,
    moving: number, reduced: boolean) {
    const beat = souvenir.update(age, reduced);
    const lift = THREE.MathUtils.smoothstep(age, .03, .22) * (1 - THREE.MathUtils.smoothstep(age, slingDuration - .39, slingDuration - .04));
    // Bring the souvenir closer as Turi looks up or walks, so the star
    // stays within reach even when his right shoulder swings back.
    const gaze = THREE.MathUtils.clamp(look - .15, -.44, .44);
    // Leave the centre of the first-person view clear of the raised hands.
    const height = first ? 1.38 + gaze * (gaze > 0 ? .31 : .38) : 1.29;
    const depth = first ? .365 - .17 * Math.max(0, gaze) - .02 * moving : .27;
    const side = first ? (tall ? .028 : .061) : .169;
    bones.get('spine2')!.rotateY(.13 * lift);
    point.set(THREE.MathUtils.lerp(.33, side, lift), THREE.MathUtils.lerp(1.005, height, lift),
      THREE.MathUtils.lerp(.16, depth, lift));
    solveHumanoidLimb(model, bones, 'left', model.localToWorld(point));
    ornament.rotation.set(.21*(1-lift)-.13, .09, -.087, 'ZXY');
    palm.copy(ornament.quaternion).multiply(handFrame).premultiply(model.getWorldQuaternion(tilt));
    leftHand.quaternion.copy(leftHand.parent!.getWorldQuaternion(parent).invert()).multiply(palm);
    posingFingers = true;
    for (const { bone, base } of fingers) {
      base.copy(bone.quaternion);
      const target = pointer.has(bone) ? fingerRest.get(bone) : curled.get(bone);
      if (target) bone.quaternion.slerp(target, weight);
    }
    // Tap the face of the star when the paint spreads. Sample the fingertip in
    // the wrist frame so the animation follows both rigs through a walk cycle.
    ornament.visible = true;
    ornament.scale.setScalar(THREE.MathUtils.smoothstep(Math.min(age, slingDuration - age), 0, .09));
    model.worldToLocal(leftHand.localToWorld(ornament.position.set(.020,.099,-.010)));
    const rest = reduced ? 0 : (1 - beat) * THREE.MathUtils.smoothstep(age, .22, .36);
    souvenir.pendant.localToWorld(point.set(-.018 - rest*.028,-.009 - rest*.013,-.014));
    palm.copy(touchFrame).premultiply(model.getWorldQuaternion(tilt));
    hand.worldToLocal(fingertip.getWorldPosition(rightPalm));
    rightPalm.multiply(hand.getWorldScale(wristScale)).applyQuaternion(palm);
    point.sub(rightPalm);
    point.lerp(model.localToWorld(leftPalm.set(-.3,1.05,.16)), 1-lift);
    solveHumanoidLimb(model, bones, 'right', point);
    hand.quaternion.copy(hand.parent!.getWorldQuaternion(parent).invert()).multiply(palm);
    for (const { bone, base } of upperBody) bone.quaternion.slerp(base, 1 - weight);
    model.worldToLocal(leftHand.localToWorld(ornament.position.set(.020,.099,-.010)));
    ornament.quaternion.copy(model.getWorldQuaternion(parent).invert())
      .multiply(leftHand.getWorldQuaternion(tilt)).multiply(gripFrame);
    fitCuffs(weight,first,gaze);
  }

  function fitCuffs(weight:number, first:boolean, gaze:number) {
    for (const [i, wrist] of wrists.entries()) {
      const cuff = cuffs[i];
      model.worldToLocal(wrist.getWorldPosition(cuff.position));
      model.worldToLocal(forearms[i].getWorldPosition(point));
      cuff.quaternion.setFromUnitVectors(up, along.subVectors(cuff.position, point).normalize());
      cuff.visible = true;
      // The bent wrist is wider than the sleeve when looking up in eye view.
      const width = i && first ? weight * (1 + .16 * THREE.MathUtils.smoothstep(gaze, 0, .4)) : weight;
      cuff.scale.set(width, weight, width);
    }
  }

  const extra = createArcadePose(group,model,'turi',undefined,curled);
  const carry = createTuriCarry(group,hands);
  const starPose = streetPose();
  let engaged = false, readiness = 0;
  function arcade(state: Parameters<typeof extra.arcade>[0], calm: boolean, star = 0, contact?: Parameters<typeof extra.arcade>[2],
    custodyPose?: ReturnType<typeof streetPose>['custodyPose']) {
    if (riding) return;
    starPose.custodyPose=custodyPose ?? null;
    const contest = !!(contact && contact.ownerId >= 0 && contact.risk);
    starPose.beacon = contest || state?.selected || state?.action || state?.guard || state?.fall || state?.stun ? 0 : star;
    starPose.active = !!custodyPose || starPose.beacon > 0;
    engaged = !!(contest || state?.selected || state?.action || state?.guard || starPose.active);
    extra.arcade(state,calm,contact,-1,starPose);
    carry.blend(custodyPose ? null : state);
    if (contest || state?.selected || state?.action || starPose.active ||
        state?.contactSpan && state.reaction || contact && contact.releasedId >= 0 && contact.respite > .65)
      fitCuffs(1.08,false,0);
  }
  let lift = 0, scanWeight = 0, callWeight = 0, callBeat = 0;
  function animate(dt: number, stride: number, rally: boolean, briefing = false, tossAge = -1, cheerAge = -1, showAge = -1, reduced = false, slipAge = -1, firstPerson = false, risk = 0, slingAge = -1, tall = false, lookPitch = 0, feedback?: ReturnType<typeof createResponse>,
    care?: ReturnType<typeof import('./recovery.mjs').createCondition> | null, turnLean = 0, signalScan = 0, callProgress = -1) {
    carry.begin(dt, briefing || !!riding || slipAge >= 0);
    extra.restore();
    seatPose.restore();
    const slip = reduced ? 0 : slipWeight(slipAge);
    const step = gait(dt,stride,slip,reduced ? 0 : turnLean,briefing || !!riding,reduced);
    const moving = step.moving;
    scanWeight = THREE.MathUtils.damp(scanWeight, signalScan > 0 ? 1 : 0, 14, dt);
    inflatable.visible = cheerAge >= 0 && cheerAge < cheerDuration;
    const raise = inflatable.visible ? THREE.MathUtils.smoothstep(cheerAge, 0, .21)
      * (1 - THREE.MathUtils.smoothstep(cheerAge, cheerDuration - .27, cheerDuration)) : 0;
    const toss = inflatable.visible ? 0 : THREE.MathUtils.smoothstep(tossAge, 0, .19) * (1 - THREE.MathUtils.smoothstep(tossAge, .56, .96));
    const pose = THREE.MathUtils.smoothstep(Math.min(showAge, artDuration('fireworks') - showAge), 0, .13);
    const painting = slingAge >= 0 && slingAge < slingDuration && !briefing && !inflatable.visible
      && showAge < 0 && tossAge < 0 && !slip;
    const display = painting ? THREE.MathUtils.smoothstep(Math.min(slingAge, slingDuration - slingAge), 0, .14) : 0;
    const responding = !painting && !reduced && !briefing && !firstPerson && !rally && cheerAge < 0
      && slipAge < 0 && showAge < 0 && tossAge < 0;
    // Blend the hands and knees together on a low stance. The arcade layer
    // handles its own leg pose whenever it owns the character.
    const cue = responding ? THREE.MathUtils.smoothstep(risk, .30, .5) : 0;
    const free = responding && !riding && !care?.remaining && !engaged && readiness<.01 && lift<.001;
    const low = brace.sample(dt,cue,free);
    const upright = THREE.MathUtils.smoothstep(risk,.75,.96);
    const guard = free ? Math.max(low,upright) : cue;
    // The two soft reactions share the existing wrist solve but follow the
    // simulation rather than the mixer. The contact and fall poses win.
    const sting = responding && feedback ? THREE.MathUtils.smoothstep(feedback.sting,0,.55) : 0;
    const cough = responding && feedback ? feedback.mist * (.74 + .26 * Math.sin(feedback.breath * 8)) : 0;
    const flinch = Math.max(guard, sting, cough);
    readiness = THREE.MathUtils.damp(readiness, engaged && !briefing ? 1 : 0, 20, dt);
    engaged = false;
    // A smooth start and stop leave room for the elbow to lead the wrist.
    const lifting = rally && !inflatable.visible && !painting && !riding;
    lift = THREE.MathUtils.clamp(lift + dt * (lifting ? 1/.26 : -1/.32),0,1);
    const raised = painting || pose > 0 ? 0 : Math.max(THREE.MathUtils.smoothstep(lift,0,1), raise);
    const faceAhead = Math.max(raise, toss, pose, slip, flinch, display, readiness, step.forward);
    idle.setEffectiveWeight((1 - moving) * (1 - faceAhead));
    forward.setEffectiveWeight((1 - moving) * faceAhead);
    // Restore the authored pose before each mixer sample, including paused frames.
    balance.restore();
    brace.restore();
    if (posingFingers) {
      for (const { bone, base } of fingers) bone.quaternion.copy(base);
      posingFingers = false;
    }
    head.scale.copy(headScale);
    for (const { bone, base } of upperBody) bone.quaternion.copy(base);
    // The full idle turns to look behind him. Loop the forward-facing end of
    // the clip for the portrait, then restore the full clip as play begins.
    idle.paused = briefing;
    if (briefing) idle.time = idle.getClip().duration - .34 + .33 * Math.cos(mixer.time * 1.65);
    mixer.update(dt);
    if (walk.enabled && walk.isScheduled()) correctTuriWalkFingers(hands, walk.getEffectiveWeight());
    // All headwear is attached to this bone. Keep it behind the near plane
    // in eye view, while retaining the same animated arms, clothes and hands.
    if (firstPerson) head.scale.setScalar(.0001);

    // Preserve the clip's vertical movement. The campaign owns horizontal travel.
    model.worldToLocal(hips.getWorldPosition(point));
    point.x = origin.x;
    point.z = origin.z;
    hips.position.copy(hips.parent!.worldToLocal(model.localToWorld(point)));

    for (const { bone, base } of upperBody) base.copy(bone.quaternion);
    posture?.settleNeck();
    const steps=step.steps;
    brace.apply(low*(1-upright),steps);
    if (riding) {
      group.rotation.y = riding.yaw;
      inflatable.visible = sign.group.visible = ornament.visible = cuffs[0].visible = cuffs[1].visible = false;
      lift = 0;
      seatPose.apply(riding, reduced);
      return;
    }
    // Anchor the two accents to earned progress. Don't restart a looping
    // cheer when the render rate changes or a partially completed call resumes.
    const speaking = callProgress >= 0 && rally && !painting && !firstPerson && !reduced &&
      !briefing && !slip && !risk && !pose && !inflatable.visible;
    callWeight = THREE.MathUtils.damp(callWeight, speaking ? 1 : 0, 11, dt);
    if (speaking) callBeat = Math.sin(callProgress * Math.PI * 4 - Math.PI / 2);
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
      const voice = reduced || firstPerson || inflatable.visible ? 0 : callWeight;
      const beat = voice * callBeat;
      if (voice > .001) {
        bones.get('spine1')!.rotateX(.035 * beat).rotateY(-.06 * voice);
        bones.get('spine2')!.rotateZ(.045 * beat);
        bones.get('neck')!.rotateX(-.03 * beat).rotateY(.05 * voice);
      }
      const wave = .46 + (1 - voice) * (reduced ? 0 : .065 * Math.sin(mixer.time * 6)) + .078 * beat;
      const bounce = .335 + .115 * cheerPulse(cheerAge);
      // The wide crowd salute is outside a portrait eye view. Keep the
      // inflatable in front of the shoulder and bob it to the same beat.
      model.worldToLocal(bones.get('rightarm')!.getWorldPosition(point));
      if (firstPerson && inflatable.visible) point.add(rightPalm.set(.105,bounce-.52,.50));
      else {
        const open = reduced ? 0 : Math.sin(raised*Math.PI);
        point.add(rightPalm.set(-.22 + .06*voice - .06*open,
          THREE.MathUtils.lerp(wave,bounce,raise),.17 + .08*voice - .055*beat + .09*open));
      }
      // Open the palm to the crowd, or wrap it around the vertical handle.
      if (inflatable.visible) {
        direction.set(.28,.32,1);
        normal.set(-1,0,.28);
      } else {
        direction.set(-.19,.96,.16);
        normal.set(.24,-.09,1);
      }
      grip(raised,inflatable.visible ? .98 : .07);
      for (const { bone, base } of upperBody) bone.quaternion.slerp(base, 1 - raised);
    }
    if (inflatable.visible) {
      // Follow the palm, keeping the print upright as the wrist rolls.
      model.worldToLocal(handPosition(inflatable.position));
      inflatable.rotation.x = firstPerson ? .24 : 0;
      inflatable.rotation.z = (firstPerson ? -.05 : .095) + .025 * Math.sin(cheerAge * Math.PI * 2);
      inflatable.scale.setScalar(raise);
    }
    if (toss > 0) {
      // The ball waits at .19 and the art preview at .22. Cradle both at
      // the same point, dip into the wind-up, then pass through release
      // at speed. A forward elbow target avoids flipping the shoulder as
      // the hand crosses the hip.
      for (const { bone, beforeToss } of upperBody) beforeToss.copy(bone.quaternion);
      const sweep = THREE.MathUtils.smoothstep(tossAge,.22,releaseTime+.10);
      const dip = Math.sin(Math.PI * THREE.MathUtils.smoothstep(tossAge,.22,releaseTime));
      const recover = THREE.MathUtils.smoothstep(tossAge,releaseTime+.08,.86);
      const extend = sweep * (1-recover);
      const motion = reduced ? 0 : 1;
      bones.get('spine1')!.rotateX(motion*(.055 + .05*dip + .043*extend));
      bones.get('spine2')!.rotateY(motion*(.34*extend - .10*dip)).rotateZ(.056*motion*dip);
      reach('left',.13+.075*dip,-.28+.06*dip,.24-.18*extend);
      if (firstPerson) point.set(-.10+.045*extend,1.305+.094*extend-.048*dip,.434+.094*extend);
      else point.set(-.371+.046*extend-.058*dip,1.072+.151*extend-.075*dip,.274+.276*extend-.116*dip);
      const open = THREE.MathUtils.smoothstep(tossAge,releaseTime-.065,releaseTime+.058);
      direction.set(.09,.16+.31*extend-.26*open,1);
      normal.set(.12,1,0);
      grip(toss,.41-.38*open);
      for (const { bone, beforeToss } of upperBody) bone.quaternion.slerp(beforeToss, 1 - toss);
    }
    // Preserve the feet from the walk clip. The saved upper-body sample
    // is restored above on every frame, including a paused render.
    if (care?.remaining && responding && feedback && !flinch && raised<.001 && !risk) {
      const weight=THREE.MathUtils.smoothstep(care.remaining,0,.7);
      const limp=care.kind==='limp' || care.kind==='fall';
      const sway=limp ? moving*Math.sin(2*Math.PI*walk.time/walk.getClip().duration) : 0;
      bones.get('spine1')!.rotateX(.10+.036*sway).rotateZ(.038+.068*sway);
      bones.get('neck')!.rotateX(care.kind==='dazed' ? .2 : .065);
      if (care.kind==='strain' || care.kind==='heat') {
        reach('left', .126,-.18,.27);
        reach('right', .02,-.14,.32);
      }
      for (const {bone,base} of upperBody) bone.quaternion.slerp(base,1-weight);
    }
    // Lead a pivot with the shoulders. On a sideways shuffle the neck
    // counter-turns so the face keeps its existing heading.
    if (responding && !risk && !flinch && !care?.remaining && raised<.001 && (step.turn || steps.pivot || steps.x)) {
      const bend=step.turn*moving;
      const lead=.105*steps.pivot+.14*steps.x;
      bones.get('spine1')!.rotateZ(.086*bend-.045*steps.x).rotateY(.42*lead);
      bones.get('spine2')!.rotateZ(.052*bend).rotateY(-.092*bend+.58*lead);
      bones.get('neck')!.rotateZ(-.053*bend).rotateY(-.15*bend-.14*steps.x+.095*steps.pivot);
    }
    if (flinch > 0 && raised < .001) {
      reaction(flinch, THREE.MathUtils.smoothstep(risk, .75, .96), cough * (1 - Math.max(guard, sting)));
    }
    ornament.visible = cuffs[0].visible = cuffs[1].visible = false;
    if (display > 0) present(slingAge, display, firstPerson, tall, lookPitch, moving, reduced);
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
    // A short wrist-link gesture: glance down, raise the forearm and bring
    // the opposite index hand towards it. Preserve the planted gait sample.
    if (scanWeight>.01 && !riding && !risk && moving<.25 && pose===0 && toss===0) {
      for (const {bone,beforeToss} of upperBody) beforeToss.copy(bone.quaternion);
      const confirm = reduced ? 0 : Math.sin(Math.PI * THREE.MathUtils.smoothstep(signalScan,.45,.78));
      bones.get('spine2')!.rotateY(-.08).rotateX(.08);
      bones.get('neck')!.rotateX(.17);
      reach('left', .02, -.26, firstPerson ? .45 : .33);
      reach('right', .16, -.28+.045*confirm, firstPerson ? .42 : .31);
      hand.rotateZ(-.13);
      wrists[0].rotateX(-.16);
      for (const {bone,beforeToss} of upperBody) bone.quaternion.slerp(beforeToss,1-scanWeight);
      fitCuffs(scanWeight,firstPerson,0);
    }
  }

  const release = prepareTiranaPortrait(model);
  prepareTuriWardrobe(model, selectedTuriOutfit());
  const { wear, displayModels } = attachGear(model, bones, original);
  model.add(inflatable, sign.group, ornament, ...cuffs);
  animate(0, 0, false);
  function dispose() {
    group.removeFromParent();
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    release();
    disposeModel([model]);
  }
  // The press double clones only the dressed skeleton. World pickups,
  // effects and the playable camera stay on the original outer group.
  const broadcast = {
    body: model.getObjectByName('player-authored-transform')!, headScale,
    idle: idle.getClip(), walk: walk.getClip(), run: run.getClip(), origin
  };
  return { group, animate, arcade, restOnCot: () => seatPose.restOnCot(group), rescue:extra.rescue, drive, carryOffset: carry.offset, handPosition, festivalPosition, souvenir: ornament, wear, displayModels, broadcast, dispose };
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
