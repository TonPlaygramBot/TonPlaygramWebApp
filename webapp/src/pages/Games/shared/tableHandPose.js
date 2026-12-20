import * as T from 'three';

const v = () => new T.Vector3();
const q = () => new T.Quaternion();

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
      const first = joint('thumb' + i), second = joint('index' + i);
      if (!first || !second) continue;
      bones.set(key + 'index' + i, first);
      bones.set(key + 'thumb' + i, second);
    }
  }
  return bones;
}

// The two bundled skins do not use the same flexion axis for each phalanx.
// Calibrate once against the uncurled palm, not Euler X in the authored frame.
export function createTableFingerBend(bones, side, tile = false) {
  const key = side + 'hand';
  const hand = bones.get(key);
  if (!hand) return () => {};
  const position = (joint) => joint?.getWorldPosition(v());
  const wrist = position(hand), index = position(bones.get(key + 'index1'));
  const middle = position(bones.get(key + 'middle1'));
  const pinky = position(bones.get(key + 'pinky1'));
  const thumb = position(bones.get(key + 'thumb3'));
  const palm = middle && index && pinky
    ? middle.clone().sub(wrist).cross(index.clone().sub(pinky)).normalize()
    : null;
  if (palm && thumb?.sub(wrist).dot(palm) < 0) palm.negate();

  const joints = [];
  const weights = { index: 1, middle: .92, ring: 1.08, pinky: 1.2 };
  const spread = { index: .09, middle: .025, ring: -.055, pinky: -.14 };
  for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    for (let segment = 1; segment <= 3; segment++) {
      const joint = bones.get(key + digit + segment);
      if (!joint) continue;
      const next = bones.get(key + digit + (segment + 1));
      const previous = bones.get(key + digit + (segment - 1));
      const axis = v();
      if (palm?.lengthSq()) {
        const point = position(joint);
        const forward = next ? position(next).sub(point) : previous ? point.sub(position(previous)) : null;
        // Thumb opposition steers its tip towards the index rather than
        // curling as if the thumb had the same hinge as the other digits.
        const direction = digit === 'thumb' && index
          ? index.clone().sub(position(joint)).normalize().addScaledVector(palm, 0.4)
          : palm;
        if (forward) axis.crossVectors(forward.normalize(), direction);
      }
      if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
      else axis.applyQuaternion(joint.getWorldQuaternion(q()).invert()).normalize();
      const lateral = segment === 1 && spread[digit] && palm
        ? palm.clone().applyQuaternion(joint.getWorldQuaternion(q()).invert())
          .multiplyScalar(side === 'right' ? -1 : 1)
        : null;
      joints.push({
        joint, digit, axis, lateral, segment,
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
  const setback = v();
  const bend = q();
  // A deeper hook lets the two pads reach a narrow tile edge while the
  // flatter card grip leaves room for the remaining fan.
  const closedIndex = tile ? [.26, .925, .89] : [.405, .745, .73];
  if (base && thumbTip && tip) {
    for (const f of joints) {
      if (f.digit === 'thumb' && f.segment > 1) {
        f.joint.quaternion.multiply(bend.setFromAxisAngle(f.axis, f.weight * 1.65));
      } else if (f.digit === 'index') {
        f.joint.quaternion.multiply(bend.setFromAxisAngle(f.axis, closedIndex[f.segment - 1]));
      }
    }
    const toward = joint => base.worldToLocal(position(joint)).normalize();
    const contact = toward(tip);
    opposition.setFromUnitVectors(toward(thumbTip), contact);
    // A real grasp keeps the soft thumb pad behind the piece even at
    // full opposition. Turn it toward the wrist in the palm's own plane.
    if (middle) setback.crossVectors(contact, wrist.clone().sub(middle)
      .applyQuaternion(base.getWorldQuaternion(q()).invert())).normalize();
    for (const f of joints) f.joint.quaternion.copy(f.rest);
  }
  return (curl, pinch, aperture = 0) => {
    for (const f of joints) {
      const amount = pinch?.[f.digit] ?? pinch?.support ?? curl;
      const weight = f.weight * (weights[f.digit] ?? 1);
      const angle = weight * T.MathUtils.clamp(amount, -1, 2.1);
      const rotation = f.joint.quaternion.copy(f.rest);
      const closing = pinch?.opposition ?? 0;
      if (aperture && f.digit === 'thumb' && f.segment === 1 && setback.lengthSq()) {
        rotation.multiply(bend.setFromAxisAngle(setback, aperture));
      }
      if (closing && f.digit === 'thumb') {
        if (f.segment === 1) rotation.multiply(bend.identity().slerp(opposition, closing));
        const flex = T.MathUtils.lerp(angle, f.segment === 1 ? 0 : f.weight * 1.65, closing);
        rotation.multiply(bend.setFromAxisAngle(f.axis, flex));
      } else {
        const flex = closing && f.digit === 'index'
          ? T.MathUtils.lerp(angle, closedIndex[f.segment - 1], closing)
          : angle;
        rotation.multiply(bend.setFromAxisAngle(f.axis, flex));
      }
      if (f.lateral && pinch?.spread) rotation.multiply(
        bend.setFromAxisAngle(f.lateral, pinch.spread * spread[f.digit])
      );
    }
  };
}
