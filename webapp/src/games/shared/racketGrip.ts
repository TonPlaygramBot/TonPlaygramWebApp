import * as THREE from 'three';
import { calibrateHandRig, type HandBoneRig } from '../chess/anatomicalHand';

export type RacketGripFit = {
  along:number; inward:number; shaft:number; finger:number; thumb:number;
  // Optional precomputed anatomical closure for an exact validated model.
  // Angles are [MCP, PIP, DIP, base spread/opposition], in radians.
  digits?: Partial<Record<'Thumb'|'Index'|'Middle'|'Ring'|'Pinky', readonly [number,number,number,number]>>;
};

// Bind once on the imported hand, in its resting pose. The terminal marker on
// each Mixamo chain describes the pad position and is not another joint.
export function bindRacketGrip(hand: THREE.Bone | undefined, radius: number, fit:RacketGripFit={along: .89,inward:0,shaft:0,finger:1,thumb:1}) {
  if (!hand?.parent) return;
  const wrist = hand, forearm = hand.parent;
  const rig: HandBoneRig = { rightHand: hand };
  for (const digit of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const) {
    const chain: THREE.Bone[] = [];
    let bone = hand.children.find(
      (b) =>
        b instanceof THREE.Bone &&
        b.name.toLowerCase().includes(digit.toLowerCase())
    );
    while (bone instanceof THREE.Bone && chain.length < 3) {
      chain.push(bone);
      bone = bone.children.find((b) => b instanceof THREE.Bone);
    }
    if (chain.length !== 3) return;
    rig[`right${digit}`] = chain;
  }
  // The authored Turi asset labels the shortest metacarpal Index.
  if (
    rig.rightIndex![0].position.length() <
      rig.rightMiddle![0].position.length() * 0.65 &&
    rig.rightThumb![0].position.length() >
      rig.rightMiddle![0].position.length() * 0.8
  )
    [rig.rightIndex, rig.rightThumb] = [rig.rightThumb, rig.rightIndex];
  const handData = calibrateHandRig(rig).right;
  if (!handData) return;
  const { fingers, forward, radial } = handData;
  const axis = radial.clone().projectOnPlane(forward).normalize();
  const basis = new THREE.Quaternion()
    .setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(axis, forward, axis.clone().cross(forward))
    )
    .invert();
  const length =
    rig.rightMiddle![0].position.length() *
    hand.getWorldScale(new THREE.Vector3()).x;
  const curl = Object.entries(fingers).flatMap(([name,finger]) =>
    finger.joints.map((j, i) => {
      const angles = finger.thumb ? [0.35, 0.37, 0.19] : [0.68, 1.08, 0.67];
      const q = j.bind.clone();
      const digit = fit.digits?.[name as keyof NonNullable<RacketGripFit['digits']>];
      if (digit) {
        if (!i) {
          const axis=finger.thumb?j.oppositionAxis:j.spreadAxis;
          const angle=THREE.MathUtils.clamp(digit[3],finger.thumb?0:-j.maxSpread,finger.thumb?j.maxOpposition:j.maxSpread);
          q.multiply(new THREE.Quaternion().setFromAxisAngle(axis,angle));
        }
        q.multiply(new THREE.Quaternion().setFromAxisAngle(j.flexAxis,THREE.MathUtils.clamp(digit[i],0,j.maxFlex)));
      } else {
        if (finger.thumb && !i)
          q.multiply(
            new THREE.Quaternion().setFromAxisAngle(j.oppositionAxis, 0.39)
          );
        q.multiply(
          new THREE.Quaternion().setFromAxisAngle(j.flexAxis, angles[i]*(finger.thumb?fit.thumb:fit.finger))
        );
      }
      return { bone: j.bone, q };
    })
  );
  const matrix = new THREE.Matrix4(),
    local = new THREE.Quaternion(),
    world = new THREE.Quaternion(),
    parent = new THREE.Quaternion();
  const along = new THREE.Vector3(),
    inward = new THREE.Vector3(),
    offset = new THREE.Vector3();
  return {
    // A racket runs across the knuckles, never parallel with the fingers.
    // Compute the wrist offset before IK, then restore the same palm after it.
    offset(shaft: THREE.Vector3, courtForward: THREE.Vector3) {
      along.copy(courtForward).projectOnPlane(shaft);
      if (along.lengthSq() < 1e-6) along.set(0, 1, 0).projectOnPlane(shaft);
      along.normalize();
      inward.crossVectors(shaft, along);
      local
        .setFromRotationMatrix(matrix.makeBasis(shaft, along, inward))
        .multiply(basis);
      return offset
        .copy(along)
        .multiplyScalar(length * fit.along)
        .addScaledVector(inward, radius + length * 0.105 + fit.inward).addScaledVector(shaft,fit.shaft);
    },
    close(space: THREE.Object3D) {
      forearm.getWorldQuaternion(parent).invert();
      wrist.quaternion.copy(
        parent.multiply(space.getWorldQuaternion(world)).multiply(local)
      );
      for (const joint of curl) joint.bone.quaternion.copy(joint.q);
      wrist.updateWorldMatrix(false, true);
    }
  };
}
