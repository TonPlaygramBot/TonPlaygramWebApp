import * as THREE from 'three';
import { applyHandGrip, calibrateHandRig, solveFingerContact, type HandProfile } from '../games/chess/anatomicalHand.ts';
import { solveArm, world, palmOrientation, type Rig } from './ludoHumanMotion.ts';
import { snakeAimQuaternion, snakeWeaponProfile } from './snakeWeaponGrip.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const phase = THREE.MathUtils.smoothstep;
type Side = 'left' | 'right';
type Timing = { pickupLeadMs: number; preFireLeadMs: number; durationMs: number };

// Run before the first seated pose. Only the local lookup is corrected:
// Turi's thumb and index labels are swapped, and the fourth bones mark tips.
export function createLudoWeaponHands(source: Rig) {
  const rig = { ...source };
  for (const side of ['left', 'right']) {
    for (const digit of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      const key = side + digit;
      rig[key] = source[key]?.slice(0, 3);
    }
    const thumb = rig[side + 'Thumb'], index = rig[side + 'Index'];
    const length = rig[side + 'Middle']?.[0]?.position.length();
    if (length && thumb?.[0]?.position.length() >= .8 * length && index?.[0]?.position.length() <= .65 * length) {
      rig[side + 'Thumb'] = index;
      rig[side + 'Index'] = thumb;
    }
  }
  const profiles = calibrateHandRig(rig);
  if (!profiles.right?.fingers.Middle || !rig.rightUpperArm || !rig.rightForeArm || !rig.hips?.parent || !rig.root) return;
  const arm = world(rig.rightUpperArm).distanceTo(world(rig.rightForeArm)) +
    world(rig.rightForeArm).distanceTo(world(rig.rightHand));
  return { rig, profiles, arm };
}

type Hands = NonNullable<ReturnType<typeof createLudoWeaponHands>>;

// Fit once per pickup. Store rotations rather than solving the finger chains
// again during every animation frame. In hand space +Y points toward the index.
function bindGrip(profile: HandProfile, side: Side, radius: number, trigger: THREE.Vector3) {
  const { hand, forward, inward, fingers } = profile;
  const radial = profile.radial.clone().projectOnPlane(forward).normalize();
  const basis = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(radial, forward, radial.clone().cross(forward))).invert();
  const scale = hand.getWorldScale(V()).x;
  const length = hand.worldToLocal(world(fingers.Middle!.chain[0])).length();
  const depth = THREE.MathUtils.clamp(radius / scale + length * .16, length * .29, length * .52);
  const palm = new THREE.Object3D();
  palm.position.copy(forward).multiplyScalar(length * .96).addScaledVector(inward, depth);

  // Keep the wrist in line with the forearm. The support hand cups the
  // underside, while the index on the shooting hand follows the trigger.
  const tilt = side === 'right' ? .27 : .53;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const poses = Object.values(fingers).flatMap(finger => {
    const triggerFinger = side === 'right' && finger === fingers.Index;
    const curls = finger.thumb ? [.33, .44, .38] : triggerFinger ? [.14, .38, .25] : [.73, 1.08, .71];
    const poses = finger.joints.map((joint, i) => {
      const { bone, bind } = joint;
      const closed = bind.clone();
      if (finger.thumb && i === 0) closed.multiply(Q().setFromAxisAngle(joint.oppositionAxis, .43));
      closed.multiply(Q().setFromAxisAngle(joint.flexAxis, curls[i]));
      return { bone, bind, closed, pressed: triggerFinger ? Q() : null };
    });
    if (triggerFinger) {
      const target = palm.position.clone()
        .addScaledVector(forward, (trigger.x * c + trigger.y * s) / scale)
        .addScaledVector(radial, (trigger.y * c - trigger.x * s) / scale);
      const previous = finger.joints.map(joint => {
        joint.flex = joint.spread = joint.opposition = 0;
        return joint.bone.quaternion.clone();
      });
      solveFingerContact(finger, hand.localToWorld(target), 12);
      poses.forEach(({ bone, pressed }, i) => {
        pressed!.copy(bone.quaternion);
        bone.quaternion.copy(previous[i]);
      });
      hand.updateWorldMatrix(false, true);
    }
    return poses;
  });

  return (rig: Rig, point: THREE.Vector3, barrel: THREE.Vector3, up: THREE.Vector3,
          reach: number, pressure: number, pull: number, scoop = 0) => {
    if (reach <= 0) return;
    const support = side === 'left';
    const across = support ? barrel.clone() : up.clone();
    const fingers = support ? barrel.clone().cross(up) : barrel.clone();
    const twist = across.clone().cross(fingers);
    // Scoop a horizontal prop with the palm down, then roll into the
    // shooting grip around its socket as the muzzle comes up.
    across.applyAxisAngle(twist, scoop - tilt);
    fingers.applyAxisAngle(twist, scoop - tilt);
    const rotation = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, fingers, twist)).multiply(basis);
    const chain = [rig[side + 'UpperArm'], rig[side + 'ForeArm'], hand];
    if (!support && rig.spine) chain.push(rig.spine);
    // Use an intermediate thumb-up pose on the supporting arm. A direct
    // slerp between local wrist rotations changes sign when the rolling
    // barrel passes the half turn, flipping the palm in one frame.
    if (support && reach < 1) {
      const ready = palmOrientation(rig, side, V(0, 1, 0), V(0, 0, -1).applyQuaternion(rig.root.getWorldQuaternion(Q())));
      const current = hand.getWorldQuaternion(Q());
      current.slerp(ready, Math.min(reach * 2, 1)).slerp(rotation, Math.max(0, (reach - .12) / .88));
      rotation.copy(current);
    }
    const start = reach < 1 ? chain.map(bone => bone.quaternion.clone()) : null;
    solveArm(rig, side, palm, point, rotation, !support);
    start?.forEach((q, i) => chain[i].quaternion.slerp(q, 1 - reach));
    if (support && start) hand.quaternion.copy(hand.parent!.getWorldQuaternion(Q()).invert().multiply(rotation));
    for (const { bone, bind, closed, pressed } of poses) {
      bone.quaternion.slerp(bind, reach).slerp(closed, pressure);
      if (pressed) bone.quaternion.slerp(pressed, pull * pressure);
    }
    hand.updateWorldMatrix(true, true);
  };
}

// The same measured, +X-forward model wrapper is used on the rail and in
// flight. Hold the grip fixed while rotating, including during recoil.
export function createLudoWeaponMotion(hands: Hands, weapon: THREE.Object3D,
    parked: THREE.Object3D | undefined, id: string, twoHanded: boolean) {
  const { rig, profiles, arm } = hands;
  const meta = weapon.userData.snakeGrip;
  if (!meta || !weapon.parent || !arm) return;
  const parent = weapon.parent;
  const startRotation = (parked ?? weapon).getWorldQuaternion(Q());
  // On the flat rail +Y of the model points back toward the player.
  // Account for rotated seats and leave a vertical mount unchanged.
  const rackTilt = parked
    ? -1.29 * V(0, 1, 0).applyQuaternion(startRotation).applyQuaternion(rig.root.getWorldQuaternion(Q()).invert()).z
    : 0;
  const startScale = (parked ?? weapon).getWorldScale(V()).x;
  const heldScale = arm * snakeWeaponProfile(id).lengthInArms * (twoHanded ? .88 : 1) / meta.length;
  const grip = V().fromArray(meta.grip), support = V().fromArray(meta.support);
  const trigger = V().fromArray(meta.trigger).sub(grip).multiplyScalar(heldScale);
  const parkedGrip = parked ? parked.localToWorld(grip.clone()) : world(rig.rightHand);
  const right = bindGrip(profiles.right!, 'right', meta.gripRadius * heldScale, trigger);
  const left = twoHanded && profiles.left?.fingers.Middle && rig.leftUpperArm && rig.leftForeArm
    ? bindGrip(profiles.left, 'left', meta.gripRadius * heldScale, trigger) : null;
  const bore = (meta.muzzle[1] - grip.y) * heldScale;
  const muzzle = new THREE.Object3D();
  muzzle.position.fromArray(meta.muzzle);
  const ejection = new THREE.Object3D();
  ejection.position.set(meta.trigger[0], meta.muzzle[1], meta.gripRadius);
  weapon.add(muzzle, ejection);
  return {
    muzzle, ejection,
    update(ms: number, timing: Timing, target: THREE.Vector3, recoil: number, kick: number) {
      const pickup = timing.pickupLeadMs * .65;
      const remaining = timing.durationMs - ms;
      const reach = phase(ms, 0, pickup * .8) * phase(remaining, 0, 210);
      const close = phase(ms, pickup * .8, pickup) * phase(remaining, 190, 260);
      const lift = phase(ms, pickup, timing.preFireLeadMs) * phase(remaining, 260, 650);
      // Turn the shoulders toward off-axis tokens rather than leaving the
      // supporting palm behind when the fore-end leaves its reach.
      if (rig.spine?.parent && lift > 0) {
        const local = target.clone().sub(world(rig.rightUpperArm)).applyQuaternion(rig.root.getWorldQuaternion(Q()).invert());
        const yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -.95, .95);
        const twist = Q().setFromAxisAngle(V(0, 1, 0), yaw * .87 * lift);
        const basis = rig.spine.parent.getWorldQuaternion(Q());
        rig.spine.quaternion.premultiply(basis.clone().invert().multiply(twist).multiply(basis));
      }
      const shoulder = world(rig.rightUpperArm);
      if (rig.leftUpperArm) shoulder.lerp(world(rig.leftUpperArm), left ? .265 : .4);
      const toward = target.clone().sub(shoulder).setY(0).normalize();
      const ready = shoulder.addScaledVector(toward, arm * (left ? .56 : .90));
      ready.y -= arm * (left ? .26 : .22);
      const aiming = snakeAimQuaternion(ready, target, bore);
      const orientation = startRotation.clone().slerp(aiming, lift)
        .multiply(Q().setFromAxisAngle(V(0, 0, 1), kick * recoil));
      const barrel = V(1).applyQuaternion(orientation);
      const up = V(0, 1).applyQuaternion(orientation);
      const pivot = parkedGrip.clone().lerp(ready, lift).addScaledVector(barrel, -arm * .027 * recoil);
      pivot.y += arm * .18 * Math.sin(lift * Math.PI);
      const scale = THREE.MathUtils.lerp(startScale, heldScale, lift);
      weapon.scale.setScalar(scale).divide(parent.getWorldScale(V()));
      weapon.quaternion.copy(parent.getWorldQuaternion(Q()).invert().multiply(orientation));
      weapon.position.copy(parent.worldToLocal(pivot.clone().sub(grip.clone().multiplyScalar(scale).applyQuaternion(orientation))));
      weapon.updateWorldMatrix(false, true);
      // Release the index while the other fingers still support the prop.
      const pull = phase(ms, timing.preFireLeadMs - 125, timing.preFireLeadMs)
        * phase(remaining, 650, 1000) * (.62 + .38 * recoil);
      right(rig, pivot, barrel, up, reach, close, pull, rackTilt * (1 - phase(lift, .1, .74)));
      if (left) {
        // Start the reach at pickup and ease out through the release.
        // Applying a second smoothstep to lift compressed this motion
        // into just a few frames when lowering the weapon.
        const supportReach = phase(ms, pickup, timing.preFireLeadMs - 160) * phase(remaining, 220, 600);
        left(rig, weapon.localToWorld(support.clone()), barrel, up, supportReach, phase(lift, .33, .87), 0);
      }
      return ms >= pickup && remaining > 260;
    }
  };
}

// The RPM armrests in the shared seated pose are authored for another bind
// frame. Fit relaxed palms over the knees once and replay local rotations
// with the moving torso. Turi already has a dedicated seated arm solution.
export function restLudoHands(hands?: Hands) {
  if (!hands || hands.rig.characterId === 'turi') return;
  const { rig, profiles, arm } = hands;
  const pose: { bone: THREE.Bone; rotation: THREE.Quaternion }[] = [];
  const forward = V(0, -.12, 1).applyQuaternion(rig.root.getWorldQuaternion(Q())).normalize();
  const down = V(0, -1, 0);
  for (const side of ['right', 'left'] as const) {
    const profile = profiles[side];
    if (!profile?.fingers.Middle || !rig[side + 'UpperArm'] || !rig[side + 'ForeArm']) continue;
    const hand = profile.hand;
    const palm = new THREE.Object3D();
    palm.position.copy(hand.worldToLocal(world(profile.fingers.Middle.chain[0]))).multiplyScalar(.82);
    const inward = forward.clone().cross(down).multiplyScalar(side === 'right' ? 1 : -1);
    // Slightly forward and inboard keeps the sleeves clear of the seat back.
    const target = world(rig[side + 'UpperArm']).addScaledVector(forward, arm * .68)
      .addScaledVector(inward, arm * .13).addScaledVector(down, arm * .515);
    solveArm(rig, side, palm, target, palmOrientation(rig, side, inward, forward.clone().negate()));
    applyHandGrip(rig, side, .17);
    const chain = [rig[side + 'UpperArm'], rig[side + 'ForeArm'], hand,
      ...Object.values(profile.fingers).flatMap(finger => finger.chain)];
    for (const bone of chain) pose.push({ bone, rotation: bone.quaternion.clone() });
  }
  return () => {
    for (const { bone, rotation } of pose) bone.quaternion.copy(rotation);
  };
}
