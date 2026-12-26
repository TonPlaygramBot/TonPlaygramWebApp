import * as THREE from 'three';
import { CFG, type HumanRig } from './poolRoyalReferenceHuman.ts';
import { bankShootingShoulder, relaxArmRoll, solveArm } from './poolRoyalPlayerPose.ts';

type Hand = 'right' | 'left';
const UP = new THREE.Vector3(0, 1, 0);

/** Calibrate from the actual metacarpals while the rig is in its bind pose.
 * The GLBs have different wrist axes. Turi also has the two radial chains
 * labelled in reverse. Store joint rotations once, in parent space. */
export function fitBilliardGrip(rig: HumanRig, hand: Hand) {
  const wrist = rig.bones[`${hand}Hand`]!;
  const upper = rig.bones[`${hand}UpperArm`]!;
  const lower = rig.bones[`${hand}LowerArm`]!;
  const digits = rig[`${hand}Fingers`];
  const chains = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].map(name =>
    digits.filter(joint => joint.name.includes(name)).sort((a, b) => a.name.localeCompare(b.name)));
  if (chains.some(chain => chain.length !== 4 || chain[0].parent !== wrist)) return;
  if (chains[0][0].position.lengthSq() > chains[1][0].position.lengthSq()) {
    [chains[0], chains[1]] = [chains[1], chains[0]];
  }
  const sign = hand === 'right' ? 1 : -1;
  const across = chains[1][0].position.clone().sub(chains[4][0].position).normalize();
  const middle = chains[2][0].position;
  const normal = across.clone().cross(middle).normalize();
  const down = normal.clone().cross(across).normalize();
  const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, down, normal));
  const unbind = basis.clone().invert();
  const centre = middle.clone().applyQuaternion(unbind).multiplyScalar(wrist.getWorldScale(new THREE.Vector3()).x);
  const closed = new Map<THREE.Bone, THREE.Quaternion>();
  for (const [index, chain] of chains.entries()) {
    let parent = new THREE.Quaternion();
    for (let j = 0; j < 3; j++) {
      const bone = chain[j];
      const rest = rig.restQuats.get(bone)!;
      const child = chain[j + 1].position.clone().normalize();
      // The longer proximal phalanges on the opponent need a wider arc.
      const curl = (chain[1].position.length() > .03 ? [.62, 1.91, 3.03] : [.91, 1.85, 2.7])[j];
      const desired = index === 0
        ? new THREE.Vector3([.36, -.03, -.32][j], [.8, .92, .77][j], sign * [.78, .55, -.08][j])
        : new THREE.Vector3(0, Math.cos(curl), sign * Math.sin(curl));
      desired.normalize().applyQuaternion(basis).applyQuaternion(parent.clone().invert());
      const joint = new THREE.Quaternion().setFromUnitVectors(child.applyQuaternion(rest), desired).multiply(rest);
      closed.set(bone, joint);
      parent.multiply(joint);
    }
  }
  const joints = [upper, lower, wrist];
  const before = joints.map(() => new THREE.Quaternion());
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion();
  const inside = new THREE.Vector3(), palm = new THREE.Vector3(), axis = new THREE.Vector3();
  const pole = new THREE.Vector3(), target = new THREE.Vector3();
  return (grip: THREE.Vector3, direction: THREE.Vector3, radius: number) => {
    const weight = THREE.MathUtils.smoothstep(rig.poseT, .12, .95);
    if (!weight || direction.lengthSq() < 1e-8) return;
    axis.copy(direction).normalize();
    inside.crossVectors(UP, axis);
    if (inside.lengthSq() < 1e-8) return;
    inside.normalize();
    palm.crossVectors(inside, axis);
    rotation.setFromRotationMatrix(matrix.makeBasis(axis, palm, inside)).multiply(unbind);
    // The handle runs across the knuckles. Keep space between shaft and
    // finger bones for the skin, even on the thinner mechanical rest.
    target.copy(grip).addScaledVector(axis, -centre.x)
      .addScaledVector(palm, .012 * CFG.humanScale - centre.y)
      .addScaledVector(inside, -centre.z - sign * (radius + .012 * CFG.humanScale));
    pole.copy(palm).negate().addScaledVector(inside, -sign * .16).addScaledVector(axis, -.4);
    joints.forEach((bone, i) => before[i].copy(bone.quaternion).normalize());
    solveArm(upper, lower, wrist, target, pole);
    wrist.quaternion.copy(lower.getWorldQuaternion(new THREE.Quaternion()).normalize().invert().multiply(rotation));
    relaxArmRoll(rig, upper, lower, wrist);
    if (weight < 1) joints.forEach((bone, i) => bone.quaternion.slerp(before[i], 1 - weight).normalize());
    closed.forEach((q, bone) => bone.quaternion.slerp(q, weight).normalize());
    upper.updateMatrixWorld(true);
  };
}

// A steep cue needs room below the shooting shoulder. Raise the upper
// body over the rest while retaining the player's gaze and planted feet.
export function clearRaisedHandle(rig: HumanRig, aim: THREE.Vector3, slope: number) {
  const { spine, head, chest } = rig.bones;
  if (!spine || !head) return;
  const weight = THREE.MathUtils.smoothstep(rig.poseT, .1, 1);
  const amount = THREE.MathUtils.clamp(.52 + slope * 1.15, .52, .86) * weight;
  const gaze = head.getWorldQuaternion(new THREE.Quaternion()).normalize();
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-aim.z, 0, aim.x), amount);
  const parent = spine.parent!.getWorldQuaternion(new THREE.Quaternion()).normalize();
  spine.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent)).normalize();
  spine.updateMatrixWorld(true);
  if (chest) bankShootingShoulder(chest, aim, .55 * THREE.MathUtils.smoothstep(slope, .04, .23) * weight);
  head.quaternion.copy(head.parent!.getWorldQuaternion(parent).normalize().invert().multiply(gaze));
  head.updateMatrixWorld(true);
}
