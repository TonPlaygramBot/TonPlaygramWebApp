import * as THREE from 'three';
import { applyHandGrip, applyPinchPose, calibrateHandRig, createPinchPose } from '../games/chess/anatomicalHand.ts';
import type { HandBoneRig, PinchPose } from '../games/chess/anatomicalHand.ts';
import { rotateJointToTarget } from '../games/chess/physicalPieceMove.ts';

type DiceRig = HandBoneRig & {
  rightUpperArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
  chest?: THREE.Bone;
  spine?: THREE.Bone;
};
const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const smooth = (value: number) => {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const phase = (ms: number, from: number, to: number) => smooth((ms - from) / (to - from));

export const LUDO_DICE_TIMING = Object.freeze({
  reach: 280, close: 440, lift: 660, windup: 840, release: 1040, follow: 1200, end: 1580
});

export type LudoDiceHand = {
  rig: DiceRig;
  pinch?: PinchPose;
  radius: number;
  snakeAnatomicalRoll?: boolean;
  candidateClearance?: { approach: number; releaseLift: number; releaseRetreat: number; lateFingerCurl?: number; pinchPad?: number };
};

// Calibrate once in the imported bind pose, exactly as the Checkers hands do.
// Some Ludo imports include a fourth terminal marker; it is not a finger joint.
export function createLudoDiceHand(source: DiceRig): LudoDiceHand {
  const rig = { ...source };
  for (const digit of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const) {
    const key = `right${digit}` as const;
    rig[key] = source[key]?.slice(0, 3);
  }
  calibrateHandRig(rig);
  return { rig, radius: 0 };
}

export type DiceContact = {
  binding: LudoDiceHand;
  anchor: THREE.Vector3;
  rest: THREE.Vector3;
  restQ: THREE.Quaternion;
  gripQ: THREE.Quaternion;
  snakeRollRest?: { hand: THREE.Quaternion; forearm: THREE.Quaternion; lastWristTwist: number };
  size: number;
};

export function createLudoDiceContact(binding: LudoDiceHand, dice: THREE.Object3D, size: number): DiceContact | undefined {
  const { rig } = binding;
  const hand = rig.rightHand;
  if (!hand || !rig.rightUpperArm || !rig.rightForeArm || !dice.parent) return;
  hand.updateWorldMatrix(true, true);
  dice.updateWorldMatrix(true, true);
  const worldSize = size * Math.abs(dice.getWorldScale(V()).x);
  if (!binding.pinch || Math.abs(binding.radius - worldSize / 2) > 1e-6) {
    binding.radius = worldSize / 2;
    binding.pinch = createPinchPose(rig, binding.radius + (binding.candidateClearance?.pinchPad || 0));
  }
  // An incomplete model can still reach with its wrist without inventing joints.
  const anchor = binding.pinch?.anchor.clone() || V();
  const restQ = hand.getWorldQuaternion(Q());
  const gripQ = restQ.clone();
  const profile = calibrateHandRig(rig).right;
  if (profile && binding.pinch) {
    // A pinch axis runs from index tip to thumb tip, NOT across the knuckles.
    // Using it as the palm's lateral axis reversed this model's wrist. Build an
    // anatomical palm frame instead: fingers toward the die, palm toward table.
    const fingers = profile.forward.clone().normalize();
    const lateral = profile.radial.clone().projectOnPlane(fingers).normalize();
    const local = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(lateral, fingers, lateral.clone().cross(fingers)));
    const forward = dice.getWorldPosition(V()).sub(rig.rightUpperArm.getWorldPosition(V())).setY(0);
    if (forward.lengthSq() < 1e-8) forward.copy(fingers).applyQuaternion(restQ).setY(0);
    if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1);
    forward.normalize();
    const right = forward.clone().cross(new THREE.Vector3(0, -1, 0)).normalize();
    // A slight downward pitch keeps the wrist relaxed as the pads close.
    forward.y = -0.2;
    forward.normalize();
    gripQ.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, forward, right.clone().cross(forward)))
      .multiply(local.invert()).normalize();
  }
  const snakeRollRest = binding.snakeAnatomicalRoll && hand.parent === rig.rightForeArm ? {
    hand: hand.quaternion.clone(), forearm: rig.rightForeArm.quaternion.clone(), lastWristTwist: 0
  } : undefined;
  return { binding, anchor, rest: hand.localToWorld(anchor.clone()), restQ, gripQ, size: worldSize,
    ...(snakeRollRest ? { snakeRollRest } : {}) };
}

// Axial twist belongs primarily to forearm pronation/supination, not the
// wrist. This helper deliberately does not change the existing palm target,
// grip quaternion or finger contact; it only redistributes axial rotation.
const snakeWristLimit = THREE.MathUtils.degToRad(15);
const snakeForearmLimit = THREE.MathUtils.degToRad(80);
const snakeTransferLimit = THREE.MathUtils.degToRad(55);
function signedAxialTwist(q: THREE.Quaternion, axis: THREE.Vector3) {
  const along = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  if (Math.hypot(along, q.w) < 1e-7) return null;
  return 2 * Math.atan2(along, q.w);
}
function unwrapAxialTwist(angle: number, previous: number) {
  const turn = 2 * Math.PI;
  return previous + (((angle - previous + Math.PI) % turn + turn) % turn - Math.PI);
}
function boundedAxialTransfer(wristTwist: number, forearmTwist: number) {
  const excess = wristTwist - THREE.MathUtils.clamp(wristTwist, -snakeWristLimit, snakeWristLimit);
  const capacity = excess >= 0
    ? Math.max(0, snakeForearmLimit - forearmTwist)
    : Math.max(0, snakeForearmLimit + forearmTwist);
  return Math.sign(excess) * Math.min(Math.abs(excess), snakeTransferLimit, capacity);
}
function correctSnakeRollWrist(contact: DiceContact, reach: number) {
  const { binding: { rig }, snakeRollRest: rest } = contact;
  const hand = rig.rightHand, forearm = rig.rightForeArm;
  if (!rest || !hand || !forearm || hand.parent !== forearm) return;
  // The paired local rotations preserve every descendant transform only when
  // the forearm's local scale is uniform. Unsupported imports are unchanged.
  const scale = forearm.scale;
  if (!(scale.x > 0) || Math.max(Math.abs(scale.x - scale.y), Math.abs(scale.x - scale.z)) > 1e-5) return;
  const axis = hand.position.clone();
  if (axis.lengthSq() < 1e-10) return;
  axis.normalize();
  const wristDelta = hand.quaternion.clone().multiply(rest.hand.clone().invert()).normalize();
  const rawWrist = signedAxialTwist(wristDelta, axis);
  const lowerDelta = rest.forearm.clone().invert().multiply(forearm.quaternion).normalize();
  const rawLower = signedAxialTwist(lowerDelta, axis);
  if (rawWrist === null || rawLower === null) return;
  const wristTwist = unwrapAxialTwist(rawWrist, rest.lastWristTwist);
  rest.lastWristTwist = wristTwist;
  const forearmTwist = unwrapAxialTwist(rawLower, 0);
  // Restore the exact authored idle posture at zero reach. The scalar
  // envelope is continuous with the existing eased approach/follow-through.
  const amount = boundedAxialTransfer(wristTwist, forearmTwist) *
    THREE.MathUtils.smoothstep(reach, 0, 0.25);
  if (Math.abs(amount) < 1e-7) return;
  const twist = Q().setFromAxisAngle(axis, amount);
  forearm.quaternion.multiply(twist).normalize();
  hand.quaternion.premultiply(twist.clone().invert()).normalize();
  forearm.updateWorldMatrix(false, true);
}

// Only rotations change: imported arm and finger lengths remain intact.
// The die is never translated to compensate for an inaccurate hand helper.
export function poseLudoDiceContact(contact: DiceContact, target: THREE.Vector3, reach: number, grip: number) {
  const { binding: { rig, pinch }, anchor, rest, restQ, gripQ, size } = contact;
  const hand = rig.rightHand!;
  applyHandGrip(rig, 'right', grip * 0.65);
  if (pinch) applyPinchPose(pinch, grip);
  const desiredQ = restQ.clone().slerp(gripQ, reach);
  const aim = rest.clone().lerp(target, reach);
  aim.y += Math.sin(reach * Math.PI) * (size * 1.3 + (contact.binding.candidateClearance?.approach || 0));
  const position = () => hand.localToWorld(anchor.clone());
  const orient = () => {
    hand.quaternion.copy(hand.parent!.getWorldQuaternion(Q()).invert().multiply(desiredQ));
    hand.updateWorldMatrix(false, true);
  };
  orient();
  const tolerance = Math.max(size * 0.015, 1e-5);
  for (let i = 0; i < 64; i++) {
    for (const joint of [rig.rightForeArm, rig.rightUpperArm]) {
      if (joint) { rotateJointToTarget(joint, position(), aim); orient(); }
    }
    if (position().distanceTo(aim) <= tolerance) break;
    // A small torso reach lets distant placements work without stretching arms.
    if (rig.chest) { rotateJointToTarget(rig.chest, position(), aim, 0.18); orient(); }
    if (rig.spine && rig.spine !== rig.chest) { rotateJointToTarget(rig.spine, position(), aim, 0.08); orient(); }
  }
  correctSnakeRollWrist(contact, reach);
}

export function sampleLudoDiceThrow(ms: number, start: THREE.Vector3, forward: THREE.Vector3, size: number) {
  const t = LUDO_DICE_TIMING;
  const lift = phase(ms, t.close, t.lift);
  const wind = phase(ms, t.lift, t.windup);
  const push = phase(ms, t.windup, t.release);
  const follow = phase(ms, t.release, t.follow);
  const position = start.clone().addScaledVector(forward, size * (-1.1 * wind + 2.5 * push + 0.65 * follow));
  position.y += size * (1.65 * lift + 0.35 * wind + 0.35 * push + 0.1 * follow);
  return {
    position,
    reach: phase(ms, 0, t.reach) * (1 - phase(ms, t.follow, t.end)),
    grip: phase(ms, t.reach, t.close) * (1 - phase(ms, t.release - 80, t.release + 60)),
    attached: ms >= t.close && ms <= t.release,
    released: ms >= t.release,
    done: ms >= t.end
  };
}

export function createLudoDiceThrow(contact: DiceContact, dice: THREE.Object3D, destination: THREE.Vector3, initialGrip = 0) {
  const start = dice.getWorldPosition(V());
  const forward = dice.parent!.localToWorld(destination.clone()).sub(start).setY(0);
  if (forward.lengthSq() < 1e-8) forward.copy(start).sub(contact.rest).setY(0);
  if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1);
  forward.normalize();
  const hand = contact.binding.rig.rightHand!;
  return {
    contact, dice, start, forward, released: false, initialGrip,
    approach: { ...contact, rest: hand.localToWorld(contact.anchor.clone()), restQ: hand.getWorldQuaternion(Q()) }
  };
}

export type LudoDiceThrow = ReturnType<typeof createLudoDiceThrow>;

// One sample drives the fingers, arm and held die. Once released, only the
// existing dice flight owns its transform; follow-through cannot pull it back.
export function updateLudoDiceThrow(action: LudoDiceThrow, elapsedMs: number) {
  const { contact, dice, start, forward } = action;
  const frame = sampleLudoDiceThrow(elapsedMs, start, forward, contact.size);
  if (elapsedMs < LUDO_DICE_TIMING.close) {
    frame.grip = THREE.MathUtils.lerp(action.initialGrip, 1, phase(elapsedMs, LUDO_DICE_TIMING.reach, LUDO_DICE_TIMING.close));
  }
  if (!action.released && dice.parent) {
    // Clamp to the exact release sample even after a dropped/background frame.
    const held = sampleLudoDiceThrow(Math.min(elapsedMs, LUDO_DICE_TIMING.release), start, forward, contact.size);
    dice.position.copy(dice.parent.worldToLocal(held.position));
  }
  const handTarget = frame.position.clone();
  const clearance = contact.binding.candidateClearance;
  if (clearance && elapsedMs > LUDO_DICE_TIMING.release) {
    const blend = phase(elapsedMs, LUDO_DICE_TIMING.release, LUDO_DICE_TIMING.release + 80) *
      (1 - phase(elapsedMs, LUDO_DICE_TIMING.follow, LUDO_DICE_TIMING.end));
    handTarget.y += blend * clearance.releaseLift;
    handTarget.addScaledVector(forward, -blend * clearance.releaseRetreat);
  }
  poseLudoDiceContact(elapsedMs <= LUDO_DICE_TIMING.reach ? action.approach : contact, handTarget, frame.reach, frame.grip);
  if (clearance?.lateFingerCurl && elapsedMs > 1360 && elapsedMs < LUDO_DICE_TIMING.end) {
    const blend = phase(elapsedMs, 1360, 1480) * (1 - phase(elapsedMs, 1520, LUDO_DICE_TIMING.end));
    const middle = calibrateHandRig(contact.binding.rig).right?.fingers.Middle;
    middle?.joints.forEach((joint, i) => {
      joint.bone.quaternion.multiply(Q().setFromAxisAngle(joint.flexAxis, blend * clearance.lateFingerCurl! * [0.48,1,0.65][i]));
      joint.bone.updateWorldMatrix(false, true);
    });
  }
  action.released ||= frame.released;
  return frame;
}

export const LUDO_DICE_FLIGHT_MS = 1100;
export const LUDO_DICE_PRESENTATION_MS = LUDO_DICE_TIMING.release + LUDO_DICE_FLIGHT_MS;

export function createLudoDiceFlight(
  dice: THREE.Object3D,
  destination: THREE.Vector3,
  { startedAt, duration = LUDO_DICE_FLIGHT_MS, bounceHeight = 0.06, reducedMotion = false }: {
    startedAt: number;
    duration?: number;
    bounceHeight?: number;
    reducedMotion?: boolean;
  }
) {
  const start = dice.position.clone();
  const rotation = dice.rotation.clone();
  const end = destination.clone();
  const spin = new THREE.Vector3(1.2 + Math.random() * 0.7, 1.35 + Math.random() * 0.65, 1.05 + Math.random() * 0.75);
  const wobble = new THREE.Vector3((Math.random() - 0.5) * 0.16, 0, (Math.random() - 0.5) * 0.16);
  return {
    update(now: number) {
      const t = THREE.MathUtils.clamp((now - startedAt) / Math.max(1, duration), 0, 1);
      const eased = 1 - (1 - t) ** 3;
      dice.position.lerpVectors(start, end, eased);
      if (!reducedMotion) {
        dice.position.addScaledVector(wobble, Math.sin(eased * Math.PI) * 0.45);
        dice.position.y += Math.sin(Math.min(1, eased * 1.25) * Math.PI) * bounceHeight * (1 - eased * 0.45);
        const angle = 0.22 * 60 * (duration / 1000) * (0.72 * t + 0.07 * (1 - (1 - t) ** 4));
        dice.rotation.set(rotation.x + spin.x * angle, rotation.y + spin.y * angle, rotation.z + spin.z * angle);
      }
      if (t < 1) return false;
      dice.position.copy(end);
      return true;
    }
  };
}
