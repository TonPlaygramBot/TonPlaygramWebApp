import * as THREE from 'three';
import { solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { slipDuration } from './campaign.mjs';

const { smoothstep, lerp, clamp } = THREE.MathUtils;

export function slipWeight(age: number) {
  const t = age / slipDuration;
  return smoothstep(t, 0, .08) * (1 - smoothstep(t, .81, 1));
}

// Work in the model's own frame so the recovery follows Turi through turns.
// Cache only the joints we modify. A paused mixer can skip unchanged tracks.
export function createSlipPose(model: THREE.Group, bones: Map<string, THREE.Bone>) {
  const hips = bones.get('hips')!, spine = bones.get('spine')!, neck = bones.get('neck')!;
  const legs = (['left', 'right'] as const).map(side => ({
    side, foot: bones.get(side + 'foot')!, ankle: new THREE.Vector3(), rotation: new THREE.Quaternion()
  }));
  const joints = [hips, spine, neck, ...legs.flatMap(({ side, foot }) =>
    [bones.get(side + 'upleg')!, bones.get(side + 'leg')!, foot]
  )].map(bone => ({ bone, rotation: new THREE.Quaternion() }));
  const center = new THREE.Vector3(), local = new THREE.Vector3();
  const pitch = new THREE.Vector3(), up = new THREE.Vector3();
  const twist = new THREE.Quaternion(), parent = new THREE.Quaternion(), world = new THREE.Quaternion();
  const arms = { open: 0, brace: 0, rise: 0 };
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
    for (const { foot, ankle, rotation } of legs) {
      model.worldToLocal(foot.getWorldPosition(ankle));
      foot.getWorldQuaternion(rotation);
    }
    pitch.set(1, 0, 0).transformDirection(model.matrixWorld);
    up.set(0, 1, 0).transformDirection(model.matrixWorld);
    const t = age / slipDuration;
    // Load one leg, follow a parabola, then absorb the landing through the
    // knees. The hips travel inside the rig, leaving gameplay and input alone.
    const flight = clamp((t - .08) / .42, 0, 1);
    const arc = .805 + flight * (1.91 - 2.445 * flight);
    const lean = smoothstep(t, .035, .27) * (1 - smoothstep(t, .4, .67));
    const rock = smoothstep(t, .47, .67) * (1 - smoothstep(t, .67, .92));
    const stand = .205 * smoothstep(t, .5, .66) + .46 * smoothstep(t, .61, .94);
    const slide = smoothstep(t, 0, .46) * (1 - smoothstep(t, .49, .77));
    model.worldToLocal(hips.getWorldPosition(local));
    local.y = lerp(local.y, arc + stand, weight);
    local.z -= .2 * slide;
    hips.position.copy(hips.parent!.worldToLocal(model.localToWorld(local)));
    // Roll the pelvis as well as the back so the torso stays long in the air.
    hips.getWorldQuaternion(world).premultiply(twist.setFromAxisAngle(pitch, -.86 * lean + .36 * rock));
    hips.quaternion.copy(hips.parent!.getWorldQuaternion(parent).invert().multiply(world));
    spine.rotateX(-.24 * lean + .39 * rock).rotateZ(-.10 * lean);
    neck.rotateX(.2 * lean - .29 * rock);
    const swing = smoothstep(t, .035, .28) * (1 - smoothstep(t, .32, .67));
    for (const { side, foot, ankle, rotation } of legs) {
      const lead = side === 'left';
      const airborne = smoothstep(t, lead ? .05 : .08, lead ? .22 : .27)
        * (1 - smoothstep(t, .33, lead ? .47 : .45));
      // Stagger the knees and contact times. Rock over the tucked foot
      // before standing with both soles flat on the ground again.
      const rest = lead ? .24 : -.13;
      const reach = lead ? .63 : .36;
      const extend = lerp(rest, reach, swing);
      ankle.x = lerp(ankle.x, lead ? .17 : -.19, weight);
      ankle.z = lerp(ankle.z, extend - .18 * slide + (lead ? 0 : .16 * slide), weight);
      ankle.y = lerp(ankle.y, lerp(.149, arc - (lead ? .27 : .45), airborne), weight);
      solveHumanoidLimb(model, bones, side, model.localToWorld(ankle), true);
      rotation.premultiply(twist.setFromAxisAngle(up, (lead ? .53 : 1.09) * weight));
      rotation.premultiply(twist.setFromAxisAngle(pitch, (lead ? -.57 : .13) * airborne));
      foot.quaternion.copy(foot.parent!.getWorldQuaternion(parent).invert().multiply(rotation));
    }
    arms.open = lean;
    arms.brace = smoothstep(t, .30, .48) * (1 - smoothstep(t, .52, .64));
    arms.rise = rock;
    return arms;
  }
  return { restore, apply };
}
