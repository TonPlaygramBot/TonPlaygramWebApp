import * as T from 'three';

/** Rotate a private bone in world space, independent of its authored local axes. */
export function aim(root: T.Object3D, bone: T.Object3D, child: T.Object3D, target: T.Vector3) {
  root.updateMatrixWorld(true);
  const p = bone.getWorldPosition(new T.Vector3());
  const from = child.getWorldPosition(new T.Vector3()).sub(p).normalize();
  const to = target.clone().sub(p).normalize();
  const delta = new T.Quaternion().setFromUnitVectors(from, to);
  const parent = bone.parent!.getWorldQuaternion(new T.Quaternion());
  bone.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent));
  root.updateMatrixWorld(true);
}

/** Two-bone IK retains limb lengths while bending knees and elbows at the seat. */
export function reach(root: T.Object3D, names: [string, string, string], end: T.Vector3, pole: T.Vector3) {
  const [a, b, c] = names.map(name => root.getObjectByName(name));
  if (!a || !b || !c) throw Error(`Driver rig is missing ${names.join('/')}`);
  root.updateMatrixWorld(true);
  const start = a.getWorldPosition(new T.Vector3());
  const mid = b.getWorldPosition(new T.Vector3());
  const tip = c.getWorldPosition(new T.Vector3());
  const l1 = start.distanceTo(mid), l2 = mid.distanceTo(tip);
  const direction = end.clone().sub(start).normalize();
  const d = T.MathUtils.clamp(start.distanceTo(end), Math.abs(l1-l2)+.001, l1+l2-.001);
  const along = (l1*l1+d*d-l2*l2)/(2*d);
  const bend = pole.clone().sub(start).addScaledVector(direction, -pole.clone().sub(start).dot(direction)).normalize();
  const elbow = start.clone().addScaledVector(direction, along).addScaledVector(bend, Math.sqrt(Math.max(0,l1*l1-along*along)));
  aim(root, a, b, elbow);
  aim(root, b, c, start.addScaledVector(direction,d));
}
