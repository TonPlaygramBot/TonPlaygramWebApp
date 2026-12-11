import * as THREE from 'three';
import { solveHumanoidLimb } from '../street-career/humanoidRig.mjs';

const { smoothstep } = THREE.MathUtils;

export function slipWeight(age: number) {
  return smoothstep(age, 0, .17) * (1 - smoothstep(age, .63, .9));
}

// Work in the model's own frame so the recovery follows Turi through turns.
// Cache only the joints we modify. A paused mixer can skip unchanged tracks.
export function createSlipPose(model: THREE.Group, bones: Map<string, THREE.Bone>) {
  const hips = bones.get('hips')!, spine = bones.get('spine')!, neck = bones.get('neck')!;
  const legs = (['left', 'right'] as const).map(side => ({
    side, foot: bones.get(side + 'foot')!, ankle: new THREE.Vector3(), rotation: new THREE.Quaternion()
  }));
  const joints = [spine, neck, ...legs.flatMap(({ side, foot }) =>
    [bones.get(side + 'upleg')!, bones.get(side + 'leg')!, foot]
  )].map(bone => ({ bone, rotation: new THREE.Quaternion() }));
  const center = new THREE.Vector3(), local = new THREE.Vector3(), axis = new THREE.Vector3();
  const twist = new THREE.Quaternion(), parent = new THREE.Quaternion();
  let applied = false;
  function restore() {
    if (!applied) return;
    hips.position.copy(center);
    for (const joint of joints) joint.bone.quaternion.copy(joint.rotation);
    applied = false;
  }

  function apply(age: number, weight: number) {
    applied = true;
    center.copy(hips.position);
    for (const joint of joints) joint.rotation.copy(joint.bone.quaternion);
    const skid = smoothstep(age, .025, .26) * (1 - smoothstep(age, .42, .74));
    const catchStep = smoothstep(age, .28, .5) * (1 - smoothstep(age, .58, .86));
    const lean = smoothstep(age, .04, .29) * (1 - smoothstep(age, .34, .60));
    const crouch = smoothstep(age, .06, .33) * (1 - smoothstep(age, .48, .82));
    for (const { foot, ankle, rotation } of legs) {
      model.worldToLocal(foot.getWorldPosition(ankle));
      foot.getWorldQuaternion(rotation);
    }
    // Sink over the supporting leg, then move the chest forward over the feet.
    model.worldToLocal(hips.getWorldPosition(local));
    local.y -= .22 * crouch;
    local.x -= .055 * crouch;
    hips.position.copy(hips.parent!.worldToLocal(model.localToWorld(local)));
    spine.rotateX(-.62 * lean + .27 * catchStep).rotateZ(-.11 * lean);
    neck.rotateX(.32 * lean - .13 * catchStep);
    axis.set(1, 0, 0).transformDirection(model.matrixWorld);
    for (const { side, foot, ankle, rotation } of legs) {
      const lead = side === 'left';
      // The lead boot glides on its heel. The trailing foot takes one short
      // step under the pelvis as the chest comes back over the planted leg.
      ankle.x = THREE.MathUtils.lerp(ankle.x, lead ? .21 : -.20, weight);
      ankle.z = THREE.MathUtils.lerp(ankle.z, lead ? .2 + .25 * skid : -.23 + .20 * catchStep, weight);
      const lift = lead ? .017 * skid : .075 * Math.sin(Math.PI * smoothstep(age, .29, .51));
      ankle.y = THREE.MathUtils.lerp(ankle.y, .149 + lift, weight);
      solveHumanoidLimb(model, bones, side, model.localToWorld(ankle), true);
      if (lead) rotation.premultiply(twist.setFromAxisAngle(axis, -.33 * skid));
      foot.quaternion.copy(foot.parent!.getWorldQuaternion(parent).invert().multiply(rotation));
    }
    return lean;
  }
  return { restore, apply };
}
