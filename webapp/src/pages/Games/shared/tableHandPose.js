import * as T from 'three';

const v = () => new T.Vector3();
const q = () => new T.Quaternion();
const KNOCK_THUMB_FLEX = [.28, .48, .32];
const KNOCK_FINGER_FLEX = [.85, 1.32, .98];

// On Turi both chains are present but the labels are exchanged. The
// anatomical thumb starts close to the wrist, well behind the knuckles.
// Only adjust this seated actor's lookup. Leave GLB names and clips intact.
export function tableHandBones(bones) {
  for (const side of ['left', 'right']) {
    const key = side + 'hand';
    const joint = name => bones.get(key + name);
    const thumb = joint('thumb1'), index = joint('index1'), middle = joint('middle1');
    if (!thumb || !index || !middle ||
        thumb.position.length() < .8 * middle.position.length() ||
        index.position.length() > .65 * middle.position.length()) continue;
    for (let i = 1; i <= 4; i++) {
      const a = key + 'thumb' + i, b = key + 'index' + i;
      const first = bones.get(a), second = bones.get(b);
      // A missing end marker belongs to its own chain too. Leaving an
      // unmatched tip behind makes the other finger aim at its own pad.
      if (first) bones.set(b, first); else bones.delete(b);
      if (second) bones.set(a, second); else bones.delete(a);
    }
  }
  return bones;
}


// The chair and contact solvers may have already rotated an arm before
// calibration. Recover each original joint frame from its own skin.
function inverseRest(root, bone) {
  const skeleton = root.getObjectByProperty('isSkinnedMesh', true)?.skeleton;
  if (!skeleton) return;
  const { bones, boneInverses } = skeleton;
  const child = boneInverses[bones.indexOf(bone)];
  const parent = boneInverses[bones.indexOf(bone.parent)];
  if (!child || !parent) return;
  const inverse = q();
  child.clone().multiply(parent.clone().invert()).decompose(v(), inverse, v());
  return inverse.normalize();
}

// Roll the forearm about the line to the wrist. Counter-rotate the hand in
// the same frame to keep every pad and the held object fixed in world space.
export function createTableWristRelease(root, lower, hand) {
  if (!lower || hand?.parent !== lower || hand.position.lengthSq() < 1e-10) return;
  const { x, y, z } = lower.scale;
  if (x <= 0 || Math.max(Math.abs(x - y), Math.abs(x - z)) > 1e-5) return;
  const wristRest = inverseRest(root, hand), armRest = inverseRest(root, lower);
  if (!wristRest || !armRest) return;
  const axis = hand.position.clone().normalize(), delta = q();
  const wristLimit = T.MathUtils.degToRad(15), armLimit = T.MathUtils.degToRad(74);
  const angle = () => {
    const dot = delta.x * axis.x + delta.y * axis.y + delta.z * axis.z;
    // Signed shortest rotation, invariant under q -> -q. Ignore a nearly
    // perpendicular half-turn whose twist is undefined.
    if (dot * dot + delta.w * delta.w < 1e-8) return 0;
    return Math.atan2(2 * delta.w * dot, delta.w * delta.w - dot * dot);
  };
  return () => {
    delta.copy(hand.quaternion).multiply(wristRest);
    const wrist = angle();
    if (Math.abs(wrist) <= wristLimit) return;
    delta.copy(armRest).multiply(lower.quaternion);
    const arm = angle();
    // Taper at the signed half-turn so a changing target cannot suddenly
    // flip the wrist as the shortest-path quaternion changes sign.
    const room = Math.max(0, armLimit - Math.sign(wrist) * arm);
    const release = Math.min(Math.abs(wrist) - wristLimit, room) *
      (1 - T.MathUtils.smoothstep(Math.max(Math.abs(wrist), Math.abs(arm)), 2.15, Math.PI));
    if (release < 1e-7) return;
    delta.setFromAxisAngle(axis, Math.sign(wrist) * release);
    lower.quaternion.multiply(delta).normalize();
    hand.quaternion.premultiply(delta.invert()).normalize();
  };
}

// The two bundled skins do not use the same flexion axis for each phalanx.
// Calibrate once against the uncurled palm. The optional surface gap is
// expressed in knuckle widths and used only for poses with a support fit.
export function createTableFingerBend(bones, side, tile = false, surfaceGapRatio = 0) {
  const key = side + 'hand';
  const hand = bones.get(key);
  if (!hand) return () => {};
  const position = (joint) => joint?.getWorldPosition(v());
  const wrist = position(hand), index = position(bones.get(key + 'index1'));
  const middle = position(bones.get(key + 'middle1'));
  const ring = position(bones.get(key + 'ring1'));
  const pinky = position(bones.get(key + 'pinky1'));
  const thumb = position(bones.get(key + 'thumb3'));
  const row = [index, middle, ring, pinky].filter(Boolean);
  if (row.length < 2) return () => {};
  const across = row[0].clone().sub(row.at(-1));
  const forwardPalm = (middle ?? ring ?? row[0]).clone().sub(wrist);
  const palm = forwardPalm.clone().cross(across).normalize();
  if (!palm.lengthSq()) return () => {};
  const facing = thumb?.sub(wrist).dot(palm) ?? 0;
  if (Math.abs(facing) < 1e-7 ? side === 'right' : facing < 0) palm.negate();

  const joints = [];
  const weights = { index: 1, middle: .92, ring: 1.08, pinky: 1.2 };
  const spread = { index: .09, middle: .025, ring: -.055, pinky: -.14 };
  for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    for (let segment = 1; segment <= 3; segment++) {
      const joint = bones.get(key + digit + segment);
      if (!joint) continue;
      const next = bones.get(key + digit + (segment + 1));
      const previous = bones.get(key + digit + (segment - 1));
      const point = position(joint);
      const forward = next ? position(next).sub(point) : previous ? point.sub(position(previous)) : null;
      if (!forward) continue;
      // Thumb opposition steers its tip towards the index rather than
      // curling as if the thumb had the same hinge as the other digits.
      const direction = digit === 'thumb' && index
        ? index.clone().sub(position(joint)).normalize().addScaledVector(palm, 0.4)
        : palm;
      const axis = v().crossVectors(forward.normalize(), direction);
      // A missing marker or zero-length phalanx cannot define a hinge.
      // Preserve its authored rest pose instead of twisting around X.
      if (axis.lengthSq() < 1e-6) continue;
      const inverse = joint.getWorldQuaternion(q()).invert();
      axis.applyQuaternion(inverse).normalize();
      const lateral = segment === 1 && spread[digit]
        ? palm.clone().applyQuaternion(inverse)
          .multiplyScalar(side === 'right' ? -1 : 1)
        : null;
      joints.push({
        joint, digit, axis, lateral, segment,
        // Fold from knuckle to fingertip. Close the thumb last so it
        // settles over the curled fingers and opens first on release.
        knockLag: (digit === 'thumb' ? .12 : 0) + (segment - 1) * .04,
        rest: joint.quaternion.clone().normalize(),
        weight: digit === 'thumb' ? [0.17, 0.11, 0.085][segment - 1] : [0.14, 0.26, 0.20][segment - 1]
      });
    }
  }
  // Build a closed pinch once from real segment lengths. Steer the
  // metacarpal toward the bent index pad. Neither finger uses world axes
  // or a per-frame iterative solver.
  const tip = bones.get(key + 'index4');
  const thumbTip = bones.get(key + 'thumb4');
  const base = bones.get(key + 'thumb1');
  const opposition = q();
  const surfaceOpposition = surfaceGapRatio ? q() : opposition;
  const setback = v();
  const abduction = v();
  const bend = q();
  // A deeper hook lets the two pads reach a narrow tile edge while the
  // flatter card grip leaves room for the remaining fan.
  const closedIndex = tile ? [.27, .84, .69] : [.36, .73, .65];
  const fullPressure = tile ? .82 : .96;
  const canPinch = base && thumbTip && tip && index && pinky &&
    joints.filter(f => f.digit === 'index' || f.digit === 'thumb').length === 6;
  if (canPinch) {
    for (const f of joints) {
      if (f.digit === 'thumb' && f.segment > 1) {
        f.joint.quaternion.multiply(bend.setFromAxisAngle(f.axis, f.weight * 1.65));
      } else if (f.digit === 'index') {
        f.joint.quaternion.multiply(bend.setFromAxisAngle(f.axis, closedIndex[f.segment - 1]));
      }
    }
    // The thumb on Turi's right hand is longer than the left. A constant
    // aperture angle leaves the wrong gap on one side. Solve the triangle
    // between the thumb base and the two bent pads once for each hand.
    const contact = base.worldToLocal(position(tip));
    const ray = base.worldToLocal(position(thumbTip));
    const thumbInverse = base.getWorldQuaternion(q()).invert();
    abduction.crossVectors(ray, across.applyQuaternion(thumbInverse)).normalize();
    const width = base.worldToLocal(index.clone()).distanceTo(base.worldToLocal(pinky.clone()));
    const reach = contact.length() * ray.length();
    if (reach > 1e-10) {
      setback.crossVectors(contact, forwardPalm.negate().applyQuaternion(thumbInverse)).normalize();
      const fit = (rotation, gap) => {
        const cosine = (contact.lengthSq() + ray.lengthSq() - gap * gap) / (2 * reach);
        const aim = contact.clone().applyAxisAngle(setback, Math.acos(T.MathUtils.clamp(cosine, -1, 1)));
        rotation.setFromUnitVectors(ray.clone().normalize(), aim.normalize());
      };
      fit(opposition, width * (tile ? .27 : .215));
      if (surfaceGapRatio) fit(surfaceOpposition, width * surfaceGapRatio);
    }
    for (const f of joints) f.joint.quaternion.copy(f.rest);
  }
  return (curl, pinch, aperture = 0, support = null) => {
    const knock = T.MathUtils.clamp(pinch?.knock ?? 0, 0, 1);
    const closing = canPinch ? T.MathUtils.clamp((pinch?.opposition ?? 0) / fullPressure, 0, 1) : 0;
    for (const f of joints) {
      const amount = pinch?.[f.digit] ?? pinch?.support ?? curl;
      const weight = f.weight * (weights[f.digit] ?? 1);
      const normalAngle = weight * T.MathUtils.clamp(amount, -1, 2.1);
      // Domino's knock uses a compact fist, not a fully splayed pass.
      const fist = f.digit === 'thumb' ? KNOCK_THUMB_FLEX : KNOCK_FINGER_FLEX;
      const angle = knock ? T.MathUtils.lerp(normalAngle, fist[f.segment - 1],
        T.MathUtils.smoothstep(knock, f.knockLag, 1)) : normalAngle;
      const rotation = f.joint.quaternion.copy(f.rest);
      if (aperture && f.digit === 'thumb' && f.segment === 1 && setback.lengthSq()) {
        rotation.multiply(bend.setFromAxisAngle(setback, aperture * (1 - closing)));
        // Open the first web space on the approach and the release.
        // Let the pad settle into the same measured pinch during carry.
        if (pinch?.spread && abduction.lengthSq()) rotation.multiply(
          bend.setFromAxisAngle(abduction, .5 * pinch.spread * (1 - closing))
        );
      }
      // Spread is a turn of the knuckle *in the palm plane*. Compose
      // it outside the bend, so flexing does not tilt its axis into
      // the pointing finger on a check or an open-handed pass.
      if (f.lateral && pinch?.spread) {
        const arc = f.digit === 'index' ? 1 - closing : 1;
        rotation.multiply(bend.setFromAxisAngle(f.lateral, pinch.spread * spread[f.digit] * arc));
      }
      if (closing && f.digit === 'thumb') {
        if (f.segment === 1) rotation.multiply(bend.identity().slerp(support ? surfaceOpposition : opposition, closing));
        const flex = T.MathUtils.lerp(angle, f.segment === 1 ? 0 : f.weight * 1.65, closing);
        rotation.multiply(bend.setFromAxisAngle(f.axis, flex));
      } else {
        const contact = f.digit === 'index' ? closedIndex : support?.[f.digit];
        const flex = closing && contact
          ? T.MathUtils.lerp(angle, contact[f.segment - 1], closing)
          : angle;
        rotation.multiply(bend.setFromAxisAngle(f.axis, flex));
      }
    }
  };
}
