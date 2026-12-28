import * as THREE from 'three';
import { bridgeSkin, updateBridgeSkin } from './poolRoyalBridgeSkin.ts';
import { CFG, type HumanRig } from './poolRoyalReferenceHuman.ts';

const UP = new THREE.Vector3(0, 1, 0);
const point = (bone: THREE.Object3D) => bone.getWorldPosition(new THREE.Vector3());
const clamp = THREE.MathUtils.clamp;
const bridgeFits = new WeakMap<HumanRig, { key: string; shift: number }>();
const padFits = new WeakMap<HumanRig, Map<string, Map<THREE.Bone, THREE.Quaternion>>>();

type FixedBridge = 'open' | 'compact' | 'raised';
export type BridgeStyle = FixedBridge | { fan: number };

export type BridgeCue = { back: THREE.Vector3; tip: THREE.Vector3; radius: number; bridgeRoll?: number };

function worldQuaternion(bone: THREE.Bone, rotation: THREE.Quaternion) {
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion()).normalize();
  bone.quaternion.copy(parent.invert().multiply(rotation)).normalize();
  bone.updateMatrixWorld(true);
}

// Transfer only axial twist upstream. The child lies on the twist axis,
// so its world position and orientation (including all digits) stay fixed.
// Reuse scratch storage in the iterative bridge fit.
const rollAxis = new THREE.Vector3();
const rollDelta = new THREE.Quaternion();
const rollParent = new THREE.Quaternion();

function transferTwist(rig: HumanRig, parent: THREE.Bone, child: THREE.Bone, share: boolean) {
  const rest = rig.restQuats.get(child);
  if (!rest || child.parent !== parent || child.position.lengthSq() < 1e-10) return;
  const axis = rollAxis.copy(child.position).normalize();
  const delta = rollDelta.copy(child.quaternion).multiply(rollParent.copy(rest).invert()).normalize();
  const dot = axis.x * delta.x + axis.y * delta.y + axis.z * delta.z;
  const neutral = rig.restQuats.get(parent);
  if (share && neutral) {
    // Split roll between shoulder and elbow by maximising the sum of
    // squared quaternion dots with their bind rotations.
    const up = rollParent.copy(neutral).invert().multiply(parent.quaternion).normalize();
    const projection = axis.x * up.x + axis.y * up.y + axis.z * up.z;
    const sin = 2 * (delta.w * dot - up.w * projection);
    const cos = delta.w ** 2 - dot ** 2 + up.w ** 2 - projection ** 2;
    if (sin * sin + cos * cos < 1e-10) return;
    delta.setFromAxisAngle(axis, Math.atan2(sin, cos));
  } else {
    if (dot * dot + delta.w * delta.w < 1e-8) return;
    delta.set(axis.x * dot, axis.y * dot, axis.z * dot, delta.w).normalize();
  }
  parent.quaternion.multiply(delta).normalize();
  child.quaternion.premultiply(delta.invert()).normalize();
}

export function relaxArmRoll(rig: HumanRig, upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone, shareElbowRoll = true) {
  transferTwist(rig, lower, hand, false);
  transferTwist(rig, upper, lower, shareElbowRoll);
}

export function bankShootingShoulder(chest: THREE.Bone, forward: THREE.Vector3, angle: number) {
  const bank = new THREE.Quaternion().setFromAxisAngle(forward, -angle);
  worldQuaternion(chest, bank.multiply(chest.getWorldQuaternion(new THREE.Quaternion())));
}

function aimBone(bone: THREE.Bone, child: THREE.Bone | undefined, target: THREE.Vector3) {
  const origin = point(bone);
  const from = child ? point(child).sub(origin).normalize() : UP.clone().transformDirection(bone.matrixWorld);
  const to = target.clone().sub(origin).normalize();
  const rotation = new THREE.Quaternion().setFromUnitVectors(from, to);
  worldQuaternion(bone, rotation.multiply(bone.getWorldQuaternion(new THREE.Quaternion()).normalize()));
}

/** Length-constrained IK: rotate joints, never stretch limbs or edit bind matrices. */
export function solveArm(upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone,
  target: THREE.Vector3, pole: THREE.Vector3) {
  const shoulder = point(upper);
  const upperLength = shoulder.distanceTo(point(lower));
  const lowerLength = point(lower).distanceTo(point(hand));
  const direction = target.clone().sub(shoulder);
  const distance = clamp(direction.length(), Math.abs(upperLength - lowerLength) + 1e-5, (upperLength + lowerLength) * 0.999);
  direction.normalize();
  const bend = pole.clone().addScaledVector(direction, -pole.dot(direction)).normalize();
  const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
  const elbow = shoulder.clone().addScaledVector(direction, along)
    .addScaledVector(bend, Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2)));
  aimBone(upper, lower, elbow);
  aimBone(lower, hand, target);
}

// Ready Player Me's hand longitudinal axis is +Y (not +Z). Its local X runs
// from thumb to little finger. This orthonormal basis keeps the palm flat.
function palmQuaternion(forward: THREE.Vector3, side: THREE.Vector3) {
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    side, forward, side.clone().cross(forward).normalize()
  )).normalize();
}

function bridgeFingers(human: HumanRig, rotation: THREE.Quaternion,
  style: FixedBridge = 'open', precise = false) {
  const chainFor = (digit: string) => {
    const label = human.model?.userData.playerCharacterId === 'turi'
      ? digit === 'Thumb' ? 'Index' : digit === 'Index' ? 'Thumb' : digit
      : digit;
    return human.leftFingers.filter(bone => bone.name.includes(label)).sort((a, b) => a.name.localeCompare(b.name));
  };
  const openThumb = precise && human.model?.userData.playerCharacterId === 'turi';
  const spreads = style === 'compact'
    // Fan the fingertips away from the ball while keeping the thumb at the shaft.
    ? { Index: .7, Middle: .94, Ring: 1.15, Pinky: 1.36 }
    : style === 'raised'
      ? { Index: -0.12, Middle: 0.18, Ring: 0.34, Pinky: 0.48 }
      // Separate the supporting fingers from the raised thumb in the
      // down-cue view. Keep the rail and crowded-ball poses independent.
      : openThumb
        ? { Index: .16, Middle: .23, Ring: .36, Pinky: .50 }
        : { Index: -0.035, Middle: 0.02, Ring: 0.20, Pinky: 0.40 };
  for (const [name, spread] of Object.entries(spreads)) {
    const chain = chainFor(name);
    for (let i = 0; i < Math.min(3, chain.length); i++) {
      // Flex progressively toward the fingertip so the pad, rather than
      // the middle joint, bears the weight of the planted hand.
      const slope = precise ? [0.04, 0.16, 0.30] : [0.10, 0.20, 0.04];
      const direction = new THREE.Vector3(spread, 1, slope[i] ?? 0.01).normalize().applyQuaternion(rotation);
      aimBone(chain[i], chain[i + 1], point(chain[i]).add(direction));
    }
  }
  // Raise the thumb alongside the index base to form an open cue channel.
  const thumb = chainFor('Thumb');
  // On Turi the radial chain is long enough to fold back under the
  // index with the standard bridge. Oppose it towards the shaft, then
  // lift the pad. The subsequent skin fit still sets actual cue clearance.
  const directions = openThumb
    ? [new THREE.Vector3(-.67, .74, .14), new THREE.Vector3(-.23, .93, -.28), new THREE.Vector3(-.08, .96, -.20)]
    : precise
    ? [new THREE.Vector3(-0.62, 0.72, 0.30), new THREE.Vector3(0.45, 0.86, 0.03), new THREE.Vector3(0.50, 0.86, -0.015)]
    : [new THREE.Vector3(-0.68, 0.74, 0.30), new THREE.Vector3(-0.45, 0.90, -0.03), new THREE.Vector3(-0.20, 0.98, -0.015)];
  for (let i = 0; i < Math.min(3, thumb.length); i++) aimBone(thumb[i], thumb[i + 1], point(thumb[i]).add(directions[i].clone().normalize().applyQuaternion(rotation)));
}

// Fit only the two endpoint poses per rig. Blend their local joint rotations
// before solving the wrist against the actual skin, shaft and obstacles.
// Never cache a separate set of knuckles for every angle of the player's aim.
const fingerBlends = new WeakMap<HumanRig, { start: THREE.Quaternion[]; open: THREE.Quaternion[] }>();

function poseBridgeFingers(human: HumanRig, channel: THREE.Quaternion, style: BridgeStyle,
  precise: boolean, plant: boolean) {
  if (typeof style === 'string') {
    bridgeFingers(human, channel, style, precise);
    if (plant && style !== 'raised') plantBridgePads(human, style);
    return;
  }
  const fingers = human.leftFingers;
  let blend = fingerBlends.get(human);
  if (!blend) {
    blend = { start: fingers.map(() => new THREE.Quaternion()), open: fingers.map(() => new THREE.Quaternion()) };
    fingerBlends.set(human, blend);
  }
  const { start, open } = blend;
  fingers.forEach((bone, i) => start[i].copy(bone.quaternion));
  bridgeFingers(human, channel, 'open', precise);
  if (plant) plantBridgePads(human, 'open');
  fingers.forEach((bone, i) => {
    open[i].copy(bone.quaternion);
    bone.quaternion.copy(start[i]);
  });
  bridgeFingers(human, channel, 'compact', precise);
  if (plant) plantBridgePads(human, 'compact');
  fingers.forEach((bone, i) => bone.quaternion.slerp(open[i], 1 - style.fan).normalize());
}

/** Skin vertices are cached once; contact uses the visible palm/fingers, not joint centres. */
export function bridgeSkinBounds(human: HumanRig) {
  return updateBridgeSkin(human, false);
}

// The four supporting pads have different lengths. Pivot each finger at its
// knuckle until its lowest skinned tip reaches the same plane as the palm.
// A level hand only changes yaw and translation, so each spread needs one fit.
function plantBridgePads(human: HumanRig, style: string) {
  let fits = padFits.get(human);
  if (!fits) padFits.set(human, fits = new Map());
  const cached = fits.get(style);
  if (cached) {
    for (const [joint, rotation] of cached) joint.quaternion.copy(rotation);
    return;
  }
  // Skin blends across neighbouring joints. With the fingers fanned around
  // a ball, flexing one finger shifts the neighbouring pad. Settle those
  // small changes before caching the final rotations for the whole stroke.
  fitFingerFlexion(human, .62);
  if (style === 'compact') {
    for (let i = 0; i < 3; i++) fitFingerFlexion(human, .05);
  }
  fits.set(style, fitFingerFlexion(human, .08));
}

function fitFingerFlexion(human: HumanRig, limit: number) {
  const thumb = human.model?.userData.playerCharacterId === 'turi' ? 'Index3' : 'Thumb3';
  const pads = new Map<THREE.Bone, { joint: THREE.Bone; origin: THREE.Vector3; direction: THREE.Vector3; angle: number }>();
  const floor = bridgeSkinBounds(human).min.y;
  for (const bone of human.leftFingers) {
    if (!bone.name.endsWith('3') || bone.name.endsWith(thumb)) continue;
    const joint = bone.parent?.parent as THREE.Bone;
    if (!joint?.isBone || joint.parent !== human.bones.leftHand) continue;
    const origin = point(joint);
    const direction = point(bone).sub(origin).setY(0).normalize();
    pads.set(bone, { joint, origin, direction, angle: Infinity });
  }
  const vertex = new THREE.Vector3();
  // bridgeSkinBounds has already sampled this pose.
  for (const { mesh, indices, points, palmCount } of bridgeSkin(human).patches) {
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let n = 0; n < palmCount; n++) {
      const i = indices[n];
      let slot = 0;
      for (let j = 1; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, slot)) slot = j;
      }
      const pad = pads.get(mesh.skeleton.bones[skinIndex.getComponent(i, slot)]);
      if (!pad) continue;
      // The lowest vertex changes as the finger bends. Stop at the first
      // point on the pad that would meet the cloth during that rotation.
      vertex.subVectors(points[n], pad.origin);
      const along = vertex.dot(pad.direction);
      if (along <= 0) continue;
      const pitch = Math.atan2(vertex.y, along);
      const target = Math.asin(clamp((floor - pad.origin.y) / Math.hypot(vertex.y, along), -1, 1));
      pad.angle = Math.min(pad.angle, pitch - target);
    }
  }
  const rotations = new Map<THREE.Bone, THREE.Quaternion>();
  for (const { joint, direction, angle } of pads.values()) {
    if (!Number.isFinite(angle)) continue;
    const axis = new THREE.Vector3(direction.z, 0, -direction.x);
    const turn = new THREE.Quaternion().setFromAxisAngle(axis, clamp(angle, 0, limit));
    worldQuaternion(joint, turn.multiply(joint.getWorldQuaternion(new THREE.Quaternion())));
    rotations.set(joint, joint.quaternion.clone());
  }
  return rotations;
}

/** The minimum distance from the shaft axis to the visible hand triangles.
 * Projecting to the shaft cross-section also catches triangle interiors, which
 * a vertex-only test or centre-line ray misses on the low-poly palm. */
export function bridgeCueClearance(human: HumanRig, cue: BridgeCue, sideShift = 0,
  supplied?: THREE.Triangle[]) {
  const triangles = supplied ?? bridgeCueSections(human, cue);
  const origin = new THREE.Vector3(-sideShift, 0, 0), closest = new THREE.Vector3();
  let distanceSq = Infinity;
  for (const triangle of triangles) distanceSq = Math.min(distanceSq,
    triangle.closestPointToPoint(origin, closest).distanceToSquared(origin));
  return Math.sqrt(distanceSq) - cue.radius;
}

function bridgeCueSections(human: HumanRig, cue: BridgeCue, sampled = false) {
  if (!sampled) updateBridgeSkin(human, false);
  const skin = bridgeSkin(human);
  const axis = cue.tip.clone().sub(cue.back).normalize();
  const side = new THREE.Vector3(axis.z, 0, -axis.x).normalize();
  const up = new THREE.Vector3().crossVectors(axis, side).normalize();
  for (const { points, palmCount } of skin.patches) {
    for (let n = 0; n < palmCount; n++) {
      const v = points[n].sub(cue.back);
      v.set(v.dot(side), v.dot(up), 0);
    }
  }
  return skin.shaft;
}

function fitBridgeChannel(human: HumanRig, cue: BridgeCue, bridge: THREE.Vector3,
  clothY: number, style: BridgeStyle, sampled: boolean) {
  const axis = cue.tip.clone().sub(cue.back).normalize();
  const along = bridge.clone().sub(cue.back).dot(axis);
  const height = cue.back.y + axis.y * along - clothY;
  // Never reuse a reach-limited approach fit at full address.
  const spread = typeof style === 'string' ? style : style.fan;
  const key = `${human.poseT > .95}:${spread}:${cue.bridgeRoll ?? 0}:${height.toFixed(3)}:${axis.y.toFixed(3)}:${cue.radius.toFixed(4)}`;
  const cached = bridgeFits.get(human);
  if (cached?.key === key) return cached.shift;
  // During a continuous fan the shaft fit changes with every small adjustment.
  // Clip to the cue's vertical band once and reject distant faces before
  // paying for the exact closest-point test at each lateral offset.
  const limit = cue.radius + .0008 * CFG.humanScale;
  const sections = bridgeCueSections(human, cue, sampled).filter(({ a, b, c }) =>
    Math.min(a.y, b.y, c.y) <= limit && Math.max(a.y, b.y, c.y) >= -limit);
  if (!sections.length) return 0;
  const origin = new THREE.Vector3(), closest = new THREE.Vector3();
  const blockedAt = (shift: number) => {
    origin.x = -shift;
    for (const face of sections) {
      const { a, b, c } = face;
      if (Math.min(a.x, b.x, c.x) > origin.x + limit || Math.max(a.x, b.x, c.x) < origin.x - limit) continue;
      if (face.closestPointToPoint(origin, closest).distanceToSquared(origin) < limit * limit) return true;
    }
    return false;
  };
  // Approach the cue from the thumb side. Stop at skin contact; never jump
  // through a finger to another clear interval on the opposite side.
  const step = 0.004 * CFG.humanScale;
  let safe = 0.065 * CFG.humanScale;
  if (blockedAt(safe)) return 0;
  let blocked = safe;
  for (let i = 0; i < 34; i++) {
    blocked = safe - step;
    if (blockedAt(blocked)) break;
    safe = blocked;
  }
  // A high shaft can clear the entire sweep. Keep the hand centred instead
  // of parking it at the far end of the search interval.
  if (safe === blocked) return 0;
  for (let i = 0; i < 12; i++) {
    const middle = (safe + blocked) * 0.5;
    if (!blockedAt(middle)) safe = middle;
    else blocked = middle;
  }
  bridgeFits.set(human, { key, shift: safe });
  return safe;
}

/** Capture the contact pose in the detached solver space. The white may
 * already be rolling, or the host may have aimed at the next shot, when
 * the player starts picking up the cue. */
export function createBridgeMotion(human: HumanRig) {
  const position = new THREE.Vector3(), rotation = new THREE.Quaternion();
  const fingers = human.leftFingers.map(bone => bone.quaternion.clone());
  const fitted = new THREE.Vector3();
  return {
    position, rotation, fingers,
    restPole: undefined as THREE.Vector3 | undefined,
    capture(fit = 1) {
      if (fit) position.lerp(human.bones.leftHand!.getWorldPosition(fitted), fit);
      human.bones.leftHand!.getWorldQuaternion(rotation).normalize();
      human.leftFingers.forEach((joint, i) => fingers[i].copy(joint.quaternion));
    }
  };
}

export type BridgeMotion = ReturnType<typeof createBridgeMotion>;

export function refinePoolRoyalBridge(human: HumanRig, bridgeTarget: THREE.Vector3,
  forward: THREE.Vector3, clothY: number, style: BridgeStyle = 'open', cue?: BridgeCue, shoulderLift = 0, surfaceY = clothY, bridgeMotion?: BridgeMotion) {
  const weight = THREE.MathUtils.smoothstep(human.poseT, 0.1, 0.95);
  if (!weight) return;
  const b = human.bones;
  // Lower the shooting head toward the cue through the spine, leaving the
  // hips and feet in their original stance. The eye camera follows this pose.
  const torsoBones = [b.spine!, b.chest!, b.neck!, b.head!];
  const torsoBefore = torsoBones.map(bone => bone.quaternion.clone().normalize());
  const headRotation = b.head!.getWorldQuaternion(new THREE.Quaternion()).normalize();
  const headTarget = point(b.head!).setY(clothY + (0.065 + shoulderLift) * CFG.humanScale);
  for (let i = 0; i < 3; i++) {
    aimBone(b.chest!, b.head!, headTarget);
    aimBone(b.spine!, b.head!, headTarget);
    worldQuaternion(b.head!, headRotation);
  }
  if (shoulderLift) {
    bankShootingShoulder(b.chest!, forward, .5);
    worldQuaternion(b.head!, headRotation);
  }
  torsoBones.forEach((bone, i) => bone.quaternion.slerpQuaternions(torsoBefore[i], bone.quaternion.clone(), weight).normalize());
  human.modelRoot.updateMatrixWorld(true);
  // The live pickup retraces the last fitted hand, even if the next
  // shot is already on a different side. Only update the torso here.
  if (bridgeMotion && !cue) return;
  const side = new THREE.Vector3(forward.z, 0, -forward.x).normalize();
  const channel = palmQuaternion(forward, side);
  // Roll the little-finger edge up over the cushion for a parallel bridge.
  if (cue?.bridgeRoll) channel.premultiply(new THREE.Quaternion().setFromAxisAngle(forward, cue.bridgeRoll));
  const rotation = channel.clone();
  // Project the wrist roll across the authored knuckles. Only Turi has
  // exchanged labels on the two radial fingers.
  const turi = human.model?.userData.playerCharacterId === 'turi';
  if (turi || human.leftFingers.length === 15) {
    const pinky = human.leftFingers.find(f => f.name.endsWith('Pinky1'));
    const index = human.leftFingers.find(f => f.name.endsWith(turi ? 'Thumb1' : 'Index1'));
    if (pinky && index) {
      const across = pinky.position.clone().sub(index.position).setY(0).normalize();
      rotation.multiply(new THREE.Quaternion().setFromUnitVectors(across, new THREE.Vector3(1, 0, 0)));
    }
  }
  const bones = [b.leftUpperArm!, b.leftLowerArm!, b.leftHand!, ...human.leftFingers];
  // Turi's wrist is thicker than the distal palm. Incline the palm toward
  // the cloth before flexing the fingers, leaving the thumb channel raised.
  if (turi && cue && !cue.bridgeRoll && style !== 'raised') {
    rotation.premultiply(new THREE.Quaternion().setFromAxisAngle(side, .20));
  }
  const previous = bridgeMotion ? [] : bones.map(bone => bone.quaternion.clone().normalize());
  // Start from the actual rendered cue axis rather than a fixed ball offset,
  // then place the palm slightly beside it so the thumb/index channel supports
  // the shaft without the wrist floating or intersecting the cue.
  // For a rail bridge keep the heel behind the cushion. This leaves the
  // fingertips on its top and keeps the arm in range through the backswing.
  const wrist = bridgeTarget.clone()
    .addScaledVector(side, 0.1 * CFG.humanScale)
    .addScaledVector(forward, (surfaceY > clothY ? -.15 : -.033) * CFG.humanScale)
    .setY(surfaceY + 0.031 * CFG.humanScale);
  // On approach the shoulder is still too far away to fit the hand to
  // the shaft. Use the intended wrist position until it comes into reach.
  // The transit solver only needs the open hand shape and orientation.
  const fit = THREE.MathUtils.smoothstep(human.poseT, .6, .95);
  if (bridgeMotion && fit < 1) bridgeMotion.position.copy(wrist);
  if (bridgeMotion && !fit) {
    worldQuaternion(b.leftHand!, rotation);
    poseBridgeFingers(human, channel, style, true, false);
    bridgeMotion.capture(0);
    return;
  }
  const shoulder = point(b.leftUpperArm!);
  const reach = (shoulder.distanceTo(point(b.leftLowerArm!)) + point(b.leftLowerArm!).distanceTo(point(b.leftHand!))) * 0.97;
  // Move back along the shaft whenever the lateral fit would exceed arm
  // length. This keeps the wrist on the cue line and the pads on the table.
  const keepInReach = () => {
    const delta = wrist.clone().sub(shoulder);
    const along = delta.dot(forward);
    const perpendicularSq = delta.lengthSq() - along * along;
    if (delta.lengthSq() > reach * reach && perpendicularSq < reach * reach) {
      wrist.addScaledVector(forward, Math.sqrt(reach * reach - perpendicularSq) - along);
    }
  };
  keepInReach();
  // A raised shooting shoulder frees the bridge elbow to trail the palm.
  const pole = shoulderLift
    ? forward.clone().negate().addScaledVector(UP, .15).addScaledVector(side, .1).normalize()
    : side.clone().addScaledVector(UP, .16).addScaledVector(forward, -.3).normalize();
  const place = () => {
    solveArm(b.leftUpperArm!, b.leftLowerArm!, b.leftHand!, wrist, pole);
    worldQuaternion(b.leftHand!, rotation);
    if (shoulderLift) relaxArmRoll(human, b.leftUpperArm!, b.leftLowerArm!, b.leftHand!);
  };
  place();
  // A parallel cushion bridge deliberately raises the outside fingers.
  poseBridgeFingers(human, channel, style, Boolean(cue), Boolean(cue && !cue.bridgeRoll));
  // Settle the skinned finger pads onto the cloth or cushion and resolve
  // the arm at its real length after each correction. Project this same
  // skin sample onto the shaft only if the wrist hasn't moved since then.
  let sampled = false;
  for (let i = 0; i < 4; i++) {
    const clearance = surfaceY + 0.0014 * CFG.humanScale - bridgeSkinBounds(human).min.y;
    if (Math.abs(clearance) < 0.0005) { sampled = true; break; }
    wrist.y += clearance;
    place();
  }
  if (cue && (bridgeMotion || human.poseT > 0.95)) {
    const shift = fitBridgeChannel(human, cue, bridgeTarget, surfaceY, style, sampled);
    wrist.addScaledVector(side, shift);
    // On a level cue we can still slide the wrist back after fitting it.
    // On a raised cue sliding now would lose contact with the shaft.
    if (Math.abs(cue.back.y - cue.tip.y) < .01 * CFG.humanScale) keepInReach();
    place();
  }
  if (bridgeMotion && human.poseT < 1) bridgeMotion.capture(fit);
  if (!bridgeMotion) bones.forEach((bone, i) => bone.quaternion.slerpQuaternions(previous[i], bone.quaternion.clone(), weight).normalize());
  human.modelRoot.updateMatrixWorld(true);
}

export type HumanEyeView = {
  position: THREE.Vector3; target: THREE.Vector3; blend: number;
  /** Projection retained when a shot snapshots an intermediate or standing view. */
  fov?: number; zoom?: number;
};

// Both production eye cameras use a 66-degree vertical field of view. Keep
// the cue ball below the middle of the PHONE screen, with room for the shot
// ahead and the bridge/cue below. This is a gaze correction, never a lens dolly.
export const POOL_ROYAL_EYE_FOV = 66;
export const POOL_ROYAL_CUE_BALL_SCREEN_Y = -0.28;

export function poolRoyalPlayerLookTarget(eye: THREE.Vector3, ball: THREE.Vector3) {
  const toBall = ball.clone().sub(eye);
  const distance = toBall.length();
  const horizontal = Math.hypot(toBall.x, toBall.z);
  if (horizontal < 1e-8) return ball.clone();
  const framingAngle = Math.atan(-POOL_ROYAL_CUE_BALL_SCREEN_Y * Math.tan(THREE.MathUtils.degToRad(POOL_ROYAL_EYE_FOV / 2)));
  const pitch = Math.atan2(toBall.y, horizontal) + framingAngle;
  return eye.clone().add(new THREE.Vector3(
    toBall.x / horizontal * Math.cos(pitch),
    Math.sin(pitch),
    toBall.z / horizontal * Math.cos(pitch)
  ).multiplyScalar(distance));
}

/** Eyes and target are in the controller parent's coordinates, including floor and scale. */
export function poolRoyalEyeView(human: HumanRig, group: THREE.Group, ball: THREE.Vector3,
  forward: THREE.Vector3, ballRadius: number, exactEyes = false): HumanEyeView | null {
  const left = human.model?.getObjectByName('LeftEye');
  const right = human.model?.getObjectByName('RightEye');
  if (!left || !right || (!exactEyes && human.poseT < 0.2)) return null;
  group.updateWorldMatrix(true, true);
  const eye = point(left).lerp(point(right), 0.5);
  group.parent!.worldToLocal(eye);
  // Older integrations retain their offset. Pool uses the anatomical midpoint;
  // camera-specific face suppression handles self-occlusion without moving it.
  if (!exactEyes) eye.addScaledVector(forward, ballRadius * 2);
  const target = exactEyes ? poolRoyalPlayerLookTarget(eye, ball)
    : ball.clone().addScaledVector(forward, ballRadius * 5);
  // The player lens follows the real eyes while standing, walking and bending
  // into the shot. Blending with the orbit camera puts the lens outside the
  // head during every aim adjustment and can look straight through the face.
  return { position: eye, target, blend: exactEyes ? 1 : THREE.MathUtils.smoothstep(human.poseT, 0.2, 0.95) };
}
