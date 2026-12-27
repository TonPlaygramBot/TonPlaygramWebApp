import * as THREE from 'three';
import { CFG, type HumanRig } from './poolRoyalReferenceHuman.ts';
import { bankShootingShoulder, relaxArmRoll, solveArm } from './poolRoyalPlayerPose.ts';

type Hand = 'right' | 'left';
const UP = new THREE.Vector3(0, 1, 0);

// Handle fits sampled on the two skinned hands at 14.25 mm and 10.83 mm
// radii in body space. Each row is a digit from thumb to pinky, each
// column a phalanx from base to tip. Angles are absolute in the palm frame,
// in radians. Only the thumb also spreads along the shaft to oppose the pads.
const WIDE_RADIUS = .01425 * CFG.humanScale;
const NARROW_RADIUS = .01083 * CFG.humanScale;
const shortFingers = {
  pad: .0203,
  wide: {
    spread: [.664, .323, -.759],
    curl: [[1.443, 1.149, -.247], [.591, 1.562, 2.123], [.716, 1.58, 2.285], [.674, 1.323, 2.057], [.68, 1.276, 1.961]]
  },
  narrow: {
    spread: [.717, .362, -.733],
    curl: [[1.363, 1.043, -.371], [.455, 1.773, 2.279], [.563, 1.744, 2.469], [.602, 1.543, 2.213], [.576, 1.474, 2.219]]
  }
};
const longFingers = {
  pad: .0259,
  wide: {
    spread: [.542, -.253, -.637],
    curl: [[1.305, .703, -.179], [.564, 1.733, 2.761], [.681, 1.788, 3.138], [.54, 1.867, 3.097], [.691, 1.308, 2.289]]
  },
  narrow: {
    spread: [.581, -.28, -.599],
    curl: [[1.273, .62, -.366], [.515, 1.812, 2.916], [.591, 1.871, 3.309], [.469, 1.93, 3.255], [.593, 1.478, 2.497]]
  }
};

// The 52-joint hands have longer distal pads. Calibrate the palm offset
// from the middle proximal phalanx in solver metres after height fitting.
const civilianFingers = {
  pad: .027,
  wide: {
    spread: [.6127, -.3477, -.3646],
    curl: [[1.3212, .371, -.8415], [.2156, 1.1352, 2.3709], [.3738, 1.4632, 2.9928], [.4689, 1.4844, 2.4879], [.5962, .9534, 1.9486]]
  },
  narrow: {
    spread: [.6697, -.457, -.5387],
    curl: [[1.1168, .2362, -.6953], [.1206, 1.2536, 2.4838], [.4912, 1.6315, 3.0939], [.4833, 1.4053, 2.9095], [.5518, 1.1177, 2.1467]]
  }
};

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
  const compact = chains.every(chain => chain.length === 3);
  if (chains.some(chain => chain.length !== (compact ? 3 : 4) || chain[0].parent !== wrist)) return;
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
  const scale = wrist.getWorldScale(new THREE.Vector3()).x;
  const centre = middle.clone().applyQuaternion(unbind).multiplyScalar(scale);
  const length = chains[2][1].position.length();
  const profile = hand !== 'right' ? null : compact ? civilianFingers : length > .03 ? longFingers : shortFingers;
  // Grip the butt between the middle and ring knuckles.
  if (profile) centre.x = (centre.x + chains[3][0].position.dot(across) * scale) * .5;
  centre.y -= (profile ? .004 : .012) * CFG.humanScale;
  centre.z += sign * (profile?.pad ?? .012) * CFG.humanScale;
  if (profile === civilianFingers) {
    const delta = length * scale - .037 * CFG.humanScale;
    centre.y += .3 * delta;
    centre.z += .68 * delta;
  }
  const closed: { bone: THREE.Bone; wide: THREE.Quaternion; narrow: THREE.Quaternion }[] = [];
  for (const [index, chain] of chains.entries()) {
    const wide = new THREE.Quaternion(), narrow = new THREE.Quaternion();
    const restCurl = chain[1].position.length() > .03 ? [.62, 1.91, 3.03] : [.91, 1.85, 2.7];
    const thumb = index === 0;
    for (let j = 0; j < 3; j++) {
      const bone = chain[j];
      const rest = rig.restQuats.get(bone)!;
      // The 52-joint rigs end at the distal phalanx. Its authored +Y axis
      // points to the fingertip, with no extra end marker in the skin.
      const child = (chain[j + 1]?.position.clone() ?? UP.clone()).normalize().applyQuaternion(rest);
      const joint = (parent: THREE.Quaternion, fit?: typeof shortFingers.wide) => {
        // Keep the existing left hand on the much thinner mechanical rest.
        const curl = fit?.curl[index][j] ?? restCurl[j];
        const desired = thumb && !fit
          ? new THREE.Vector3([.36, -.03, -.32][j], [.8, .92, .77][j], sign * [.78, .55, -.08][j])
          : new THREE.Vector3(thumb && fit ? Math.tan(fit.spread[j]) : 0, Math.cos(curl), sign * Math.sin(curl));
        desired.normalize().applyQuaternion(basis).applyQuaternion(parent.clone().invert());
        const q = new THREE.Quaternion().setFromUnitVectors(child, desired).multiply(rest).normalize();
        parent.multiply(q);
        return q;
      };
      const base = joint(wide, profile?.wide);
      closed.push({ bone, wide: base, narrow: profile ? joint(narrow, profile.narrow) : base });
    }
  }
  const joints = [upper, lower, wrist];
  const before = joints.map(() => new THREE.Quaternion());
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), parent = new THREE.Quaternion();
  const inside = new THREE.Vector3(), palm = new THREE.Vector3(), axis = new THREE.Vector3();
  const pole = new THREE.Vector3(), target = new THREE.Vector3(), socket = new THREE.Vector3();
  const shoulder = upper.getWorldPosition(new THREE.Vector3());
  const swing = lower.getWorldPosition(new THREE.Vector3());
  const armLength = shoulder.distanceTo(swing);
  const forearmLength = swing.distanceTo(wrist.getWorldPosition(target));
  // A carried cue is constrained to the closed hand even at poseT = 0.
  // The caller blends the requested point and direction on the way down.
  return (grip: THREE.Vector3, direction: THREE.Vector3, radius: number, shootingBlend?: number) => {
    const weight = shootingBlend === undefined ? THREE.MathUtils.smoothstep(rig.poseT, .12, .95) : 1;
    const length = direction.length();
    if (!weight || !Number.isFinite(length) || length < 1e-4) return;
    axis.copy(direction).divideScalar(length);
    inside.crossVectors(UP, axis);
    // At vertical the stick cannot define wrist roll. Carry with palm
    // facing the player's torso, then follow the shot plane at address.
    if (shootingBlend !== undefined && shootingBlend < 1) {
      palm.set(-Math.cos(rig.yaw), 0, Math.sin(rig.yaw));
      palm.addScaledVector(axis, -palm.dot(axis));
      inside.lerp(palm, 1 - shootingBlend);
    }
    if (inside.lengthSq() < 1e-8) return;
    inside.normalize();
    palm.crossVectors(inside, axis);
    rotation.setFromRotationMatrix(matrix.makeBasis(axis, palm, inside)).multiply(unbind);
    // The handle runs across the knuckles. Keep space between shaft and
    // finger bones for the skin, even on the thinner mechanical rest.
    socket.copy(centre);
    socket.z += sign * radius;
    socket.applyQuaternion(basis);
    target.copy(socket).applyQuaternion(rotation).negate().add(grip);
    pole.copy(palm).negate().addScaledVector(inside, -sign * .16).addScaledVector(axis, -.4);

    if (shootingBlend !== undefined && shootingBlend > 0 && shootingBlend < 1) {
      // A straight interpolation can pass through the shoulder as the
      // player bends. Swing the elbow out and keep the forearm aligned
      // with the palm mid-turn. Both end poses retain their exact targets.
      const amount = 4 * shootingBlend * (1 - shootingBlend);
      upper.getWorldPosition(shoulder);
      swing.subVectors(target, shoulder).addScaledVector(palm, -forearmLength)
        .addScaledVector(inside, -.7 * armLength).addScaledVector(axis, -armLength)
        .setLength(armLength).add(shoulder).addScaledVector(palm, forearmLength);
      target.lerp(swing, amount);
      pole.multiplyScalar(1 - amount).addScaledVector(palm, -amount);
    }
    if (weight < 1) joints.forEach((bone, i) => before[i].copy(bone.quaternion).normalize());
    solveArm(upper, lower, wrist, target, pole);
    wrist.quaternion.copy(lower.getWorldQuaternion(parent).normalize().invert().multiply(rotation));
    // The shooting elbow hinges as the cue lifts. Taking its axial roll
    // at the shoulder keeps the sleeve clear without moving the fingers.
    relaxArmRoll(rig, upper, lower, wrist, hand === 'left');
    if (weight < 1) joints.forEach((bone, i) => bone.quaternion.slerp(before[i], 1 - weight).normalize());
    const narrow = THREE.MathUtils.clamp((WIDE_RADIUS - radius) / (WIDE_RADIUS - NARROW_RADIUS), 0, 1);
    for (const joint of closed) {
      rotation.slerpQuaternions(joint.wide, joint.narrow, narrow);
      joint.bone.quaternion.slerp(rotation, weight).normalize();
    }
    upper.updateMatrixWorld(true);
    // For an unreachable point, the prop follows the actual wrist.
    wrist.getWorldQuaternion(rotation).normalize();
    return {
      center: wrist.getWorldPosition(new THREE.Vector3()).add(socket.applyQuaternion(rotation)),
      axis: across.clone().applyQuaternion(rotation),
      // The rest is held with a bent elbow above the handle, unlike the
      // extended cloth bridge. Preserve that bend during pickup as well.
      restPole: hand === 'left' ? pole.clone().normalize() : undefined
    };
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
