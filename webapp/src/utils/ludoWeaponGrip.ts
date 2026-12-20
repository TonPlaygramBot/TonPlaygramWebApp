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
  const heel = length * .96;
  const palm = new THREE.Object3D();
  palm.position.copy(forward).multiplyScalar(heel).addScaledVector(inward, depth);

  // The support palm cups the underside. On a straight stock, lower the
  // firing hand before fitting the index to the trigger below the grip.
  const support = side === 'left';
  const tilt = support ? .53 : trigger.y < 0 ? .10 : .27;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const drop = support ? 0 : THREE.MathUtils.clamp((length * .27 - trigger.y / scale) * .6, 0, length * .21);
  palm.position.addScaledVector(radial, drop * c).addScaledVector(forward, drop * s);

  // Turi's proximal segments are shorter relative to the palm than RPM's.
  // A fixed curl made short fingertips bury themselves in the fore-end.
  const curl = phase(fingers.Middle!.chain[1].position.length() / length, .25, .45);
  const wrap = support ? [.31 + .18 * curl, .74, .48]
    : [.38 + .52 * curl, .95 + .33 * curl, .62 + .21 * curl];
  const poses = Object.values(fingers).flatMap(finger => {
    const triggerFinger = side === 'right' && finger === fingers.Index;
    const curls = finger.thumb ? [.23, .32, .21] : triggerFinger ? [.14, .38, .25]
      : finger === fingers.Index ? [wrap[0] - .14, .59, .38] : wrap;
    const delay = finger.thumb ? .27 : finger === fingers.Pinky ? .18 : finger === fingers.Ring ? .09 : 0;
    const poses = finger.joints.map((joint, i) => {
      const { bone, bind } = joint;
      const closed = bind.clone();
      if (finger.thumb && i === 0) closed.multiply(Q().setFromAxisAngle(joint.oppositionAxis, .43));
      closed.multiply(Q().setFromAxisAngle(joint.flexAxis, curls[i]));
      return { bone, bind, closed, delay, pressed: triggerFinger ? Q() : null };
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

  const apply = (rig: Rig, point: THREE.Vector3, barrel: THREE.Vector3, up: THREE.Vector3,
          reach: number, pressure: number, pull: number, scoop = 0) => {
    if (reach <= 0) return;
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
    for (const { bone, bind, closed, delay, pressed } of poses) {
      // Close from the middle finger outwards and release the thumb first.
      bone.quaternion.slerp(bind, reach).slerp(closed, phase(pressure, delay, 1));
      if (pressed) bone.quaternion.slerp(pressed, pull * pressure);
    }
    hand.updateWorldMatrix(true, true);
  };
  // In the held prop's frame +X runs along the barrel and +Y is up.
  const wrist = support ? V(-heel * s, -depth, -heel * c) : V(-heel * c, -heel * s - drop, depth);
  return { apply, wrist: wrist.multiplyScalar(scale) };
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
  // Brace long props nearer the shoulder. Recoil pivots about the butt
  // for a supported prop and about the wrist for a one-handed prop.
  const fulcrum = left ? V().fromArray(meta.stock).sub(grip).multiplyScalar(heldScale) : right.wrist;
  const extension = left ? THREE.MathUtils.clamp(-fulcrum.x / arm + .2, .48, .56) : .90;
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
      const close = phase(ms, pickup * .58, pickup) * phase(remaining, 165, 260);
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
      if (rig.leftUpperArm) shoulder.lerp(world(rig.leftUpperArm), left ? .185 : .4);
      const toward = target.clone().sub(shoulder).setY(0).normalize();
      const ready = shoulder.addScaledVector(toward, arm * extension);
      ready.y -= arm * .22;
      const aiming = snakeAimQuaternion(ready, target, bore);
      const orientation = startRotation.clone().slerp(aiming, lift);
      const pivot = parkedGrip.clone().lerp(ready, lift);
      pivot.y += arm * .08 * Math.sin(lift * Math.PI);
      // The volley supplies a linear recovery ramp. Ease into rest even
      // when frames are skipped. Solve both arms from the displaced grip.
      const impact = phase(recoil, 0, 1) * lift;
      if (impact > 0) {
        const travel = arm * (left ? .027 : .014) * impact;
        const pitch = kick * (left ? .74 : 2.15) * impact;
        const rotation = Q().setFromAxisAngle(V(0, 0, 1), pitch);
        const offset = fulcrum.clone().sub(fulcrum.clone().applyQuaternion(rotation));
        offset.x -= travel;
        pivot.add(offset.applyQuaternion(orientation));
        orientation.multiply(rotation);
      }
      const barrel = V(1).applyQuaternion(orientation);
      const up = V(0, 1).applyQuaternion(orientation);
      const scale = THREE.MathUtils.lerp(startScale, heldScale, lift);
      weapon.scale.setScalar(scale).divide(parent.getWorldScale(V()));
      weapon.quaternion.copy(parent.getWorldQuaternion(Q()).invert().multiply(orientation));
      weapon.position.copy(parent.worldToLocal(pivot.clone().sub(grip.clone().multiplyScalar(scale).applyQuaternion(orientation))));
      weapon.updateWorldMatrix(false, true);
      // Release the index while the other fingers still support the prop.
      const pull = phase(ms, timing.preFireLeadMs - 125, timing.preFireLeadMs)
        * phase(remaining, 650, 1000) * (.72 + .28 * impact);
      right.apply(rig, pivot, barrel, up, reach, close, pull, rackTilt * (1 - phase(lift, .1, .74)));
      if (left) {
        // Start the reach at pickup and ease out through the release.
        // Applying a second smoothstep to lift compressed this motion
        // into just a few frames when lowering the weapon.
        const supportReach = phase(ms, pickup, timing.preFireLeadMs - 160) * phase(remaining, 220, 600);
        left.apply(rig, weapon.localToWorld(support.clone()), barrel, up, supportReach, phase(supportReach, .55, 1), 0);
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
