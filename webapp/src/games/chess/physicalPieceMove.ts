import * as THREE from 'three';
import {
  applyHandGrip,
  applyPinchPose,
  createPinchPose
} from './anatomicalHand.ts';
import type { HandBoneRig, PinchPose } from './anatomicalHand.ts';
export { tipPosition } from './anatomicalHand.ts';

export const PHYSICAL_MOVE_DURATION_MS = 1600;
export type FingerRig = HandBoneRig & {
  rightUpperArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
  rightHand?: THREE.Bone;
  rightThumb?: THREE.Bone[];
  rightIndex?: THREE.Bone[];
  rightMiddle?: THREE.Bone[];
  chest?: THREE.Bone;
  spine?: THREE.Bone;
};
const smooth = (v: number) => {
  const t = THREE.MathUtils.clamp(v, 0, 1);
  // Minimum-jerk interpolation ends at zero velocity and acceleration.
  return t * t * t * (10 + t * (-15 + t * 6));
};
const phase = (u: number, a: number, b: number) => smooth((u - a) / (b - a));

export const normalizeRigBoneName = (name = '') =>
  String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/(left|right)hand(?=thumb|index|middle|ring|pinky)/g, '$1');

// One clock owns both hand and piece. In particular, the piece remains on the
// board until the fingers close, and the fingers open only after touchdown.
export function samplePhysicalMove(
  u: number,
  from: THREE.Vector3,
  to: THREE.Vector3,
  clearance: number
) {
  u = THREE.MathUtils.clamp(u, 0, 1);
  // A shallower speed peak keeps long diagonal moves readable on mobile.
  const carry = THREE.MathUtils.clamp((u - 0.43) / (0.7 - 0.43), 0, 1);
  const travel = carry * carry * (3 - 2 * carry);
  const position = from.clone().lerp(to, travel);
  // Keep the full measured clearance over neighbouring pieces. The extra
  // rise rounds off the carry instead of sliding the hand on a flat plane.
  const rise = phase(u, 0.3, 0.43) * (1 - phase(u, 0.7, 0.82));
  position.y += clearance * (rise + 0.48 * travel * (1 - travel));
  const grip = phase(u, 0.2, 0.3) * (1 - phase(u, 0.82, 0.9));
  const reach = phase(u, 0, 0.2) * (1 - phase(u, 0.9, 1));
  return {
    position,
    grip,
    reach,
    attached: u >= 0.3 && u < 0.82,
    done: u >= 1
  };
}

// World X and Z in the two board groups share a centred 8 x 8 layout.
// Follow the current contact, including castling and chained jumps. Right
// and forward are reversed at the far seat.
export function seatedReachAt(position: THREE.Vector3, tile: number, farSeat: boolean) {
  const axis = (farSeat ? -1 : 1) / (3.5 * tile);
  return {
    sideReach: THREE.MathUtils.clamp(position.x * axis, -1, 1),
    forwardReach: THREE.MathUtils.clamp((1 - position.z * axis) / 2, 0, 1)
  };
}

// Scratch storage stays inside the synchronous joint solve. Thousands of
// temporary vectors per difficult reach otherwise stall the mobile renderer.
const jointOrigin = new THREE.Vector3();
const jointFrom = new THREE.Vector3();
const jointTo = new THREE.Vector3();
const jointDelta = new THREE.Quaternion();
const jointParent = new THREE.Quaternion();
const jointLocal = new THREE.Quaternion();
const identity = new THREE.Quaternion();

// CCD works in world space, but each bone stores a rotation relative to its
// parent. Conjugate the world delta into that parent frame (including the
// opposite player's 180-degree seat rotation) before applying it.
export function rotateJointToTarget(
  bone: THREE.Bone,
  effector: THREE.Vector3,
  target: THREE.Vector3,
  strength = 1
) {
  const origin = bone.getWorldPosition(jointOrigin);
  const from = jointFrom.subVectors(effector, origin),
    to = jointTo.subVectors(target, origin);
  if (from.lengthSq() < 1e-12 || to.lengthSq() < 1e-12) return;
  const worldDelta = jointDelta.setFromUnitVectors(
    from.normalize(),
    to.normalize()
  );
  const angle = 2 * Math.acos(THREE.MathUtils.clamp(worldDelta.w, -1, 1));
  const boundedStrength = Math.min(strength, angle > 0 ? 0.35 / angle : 1);
  worldDelta.slerp(identity, 1 - boundedStrength);
  const parent = bone.parent?.getWorldQuaternion(jointParent) || identity;
  const localDelta = jointLocal.copy(parent)
    .invert()
    .multiply(worldDelta)
    .multiply(parent);
  bone.quaternion.premultiply(localDelta).normalize();
  // The next localToWorld updates the effector's ancestry. Rebuilding
  // both legs and every finger at each CCD step would dominate frame time.
  bone.updateWorldMatrix(false, false);
}

export type PhysicalMoveAction = {
  mesh: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  gripHeight?: number;
  gripRadius?: number;
  restHandWorld?: THREE.Vector3;
  gripAnchorLocal?: THREE.Vector3;
  pinchPose?: PinchPose;
};

// Cache by actor and fitted radius. Weak keys let discarded avatars and
// their joints go, even when a player changes appearance during a match.
const pinchCache = new WeakMap<FingerRig, Map<number, PinchPose>>();
function fittedPinch(rig: FingerRig, radius: number) {
  let fits = pinchCache.get(rig);
  if (!fits) pinchCache.set(rig, (fits = new Map()));
  const scale = Math.abs(rig.rightHand!.getWorldScale(new THREE.Vector3()).x);
  const key = Math.round(1e5 * radius / Math.max(scale, 1e-6));
  const cached = fits.get(key);
  if (cached) return cached;
  const pose = createPinchPose(rig, radius);
  if (pose) {
    if (fits.size >= 12) fits.clear();
    fits.set(key, pose);
  }
  return pose;
}

export function updatePhysicalPieceMove(
  rig: FingerRig,
  action: PhysicalMoveAction,
  u: number,
  clearance: number,
  frame = samplePhysicalMove(u, action.from, action.to, clearance)
) {
  const { mesh } = action;
  if (!mesh.parent || !rig.rightHand) return;
  const hand = rig.rightHand;
  hand.updateWorldMatrix(true, true);
  if (action.gripHeight === undefined) {
    mesh.updateWorldMatrix(true, true);
    // A checker pivots at its waist. A chess piece usually pivots at the
    // foot. Fit the rim or the neck using actual mesh bounds in board space.
    const body = mesh.getObjectByName('checker');
    const box = new THREE.Box3().setFromObject(body || mesh, true);
    const size = box.getSize(new THREE.Vector3());
    const pivot = mesh.getWorldPosition(new THREE.Vector3());
    const scale = Math.max(Math.abs(mesh.parent.getWorldScale(new THREE.Vector3()).y), 1e-6);
    const width = Math.min(size.x, size.z);
    const disk = body || size.y < width * 0.7;
    action.gripHeight = box.isEmpty() ? 0
      : (box.min.y - pivot.y + size.y * (disk ? 0.62 : 0.64)) / scale;
    action.gripRadius = Math.max(0.004, width * (disk ? 0.48 : 0.18));
  }
  mesh.position.copy(frame.position);
  mesh.updateWorldMatrix(true, true);
  const contact = mesh.parent.localToWorld(
    frame.position.clone().add(new THREE.Vector3(0, action.gripHeight, 0))
  );
  if (!action.gripAnchorLocal) {
    action.pinchPose = fittedPinch(rig, action.gripRadius || 0.01);
    action.gripAnchorLocal =
      action.pinchPose?.anchor.clone() || new THREE.Vector3();
  }
  applyHandGrip(rig, 'right', frame.grip);
  if (action.pinchPose) applyPinchPose(action.pinchPose, frame.grip);
  const point = new THREE.Vector3();
  const pinchPosition = () =>
    hand.localToWorld(point.copy(action.gripAnchorLocal!));
  if (!action.restHandWorld) action.restHandWorld = pinchPosition().clone();
  const pinchTarget = action.restHandWorld.clone().lerp(contact, frame.reach);
  // Raise the wrist off the board as the fingers approach and retract.
  // This arc is exactly zero throughout pinch, lift, drop and release.
  const arc = 4 * frame.reach * (1 - frame.reach);
  const span = action.restHandWorld.distanceTo(contact);
  pinchTarget.y += arc * Math.min(0.15 * span, (action.gripRadius || 0.01) * 6);
  const tolerance = Math.min(
    0.001 * Math.abs(hand.getWorldScale(new THREE.Vector3()).x),
    (action.gripRadius || 0.01) * 0.025
  );
  for (let iteration = 0; iteration < 128; iteration++) {
    for (const joint of [rig.rightForeArm, rig.rightUpperArm]) {
      if (joint) rotateJointToTarget(joint, pinchPosition(), pinchTarget);
    }
    if (pinchPosition().distanceTo(pinchTarget) > tolerance) {
      if (rig.chest)
        rotateJointToTarget(rig.chest, pinchPosition(), pinchTarget, 0.35);
      if (rig.spine && rig.spine !== rig.chest)
        rotateJointToTarget(rig.spine, pinchPosition(), pinchTarget, 0.16);
    } else {
      break;
    }
  }
  return frame;
}
