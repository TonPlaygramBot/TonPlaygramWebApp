import * as THREE from 'three';

// All distances are in court metres. Move the body the missing part of a
// reach before solving the arm. Never stretch a bone or move a physics root.
export function weightTransfer(
  shoulder: THREE.Vector3,
  wrist: THREE.Vector3,
  armLength: number,
  limit: number,
  amount: number
) {
  const shift = wrist.clone().sub(shoulder);
  const reach = Math.max(0.01, armLength - 0.018);
  const missing = shift.length() - reach;
  if (missing <= 0 || amount <= 0) return shift.set(0, 0, 0);
  const span = Math.hypot(shift.x, shift.z);
  // Sink through the knees on low shots. Keep the head above the table.
  const sink = Math.min(0.34, Math.max(0, -shift.y * 0.55), missing * 0.68);
  const lift = THREE.MathUtils.clamp(
    -sink,
    shift.y - reach * 0.93,
    shift.y + reach * 0.93
  );
  const vertical = THREE.MathUtils.clamp(lift, -0.37, 0.19);
  const horizontal = Math.sqrt(
    Math.max(0, reach * reach - (shift.y - vertical) ** 2)
  );
  const step = THREE.MathUtils.clamp(span - horizontal, 0, limit);
  shift.multiplyScalar(step / Math.max(0.0001, span));
  shift.y = vertical;
  return shift.multiplyScalar(amount);
}

// The outside foot leads. The other foot trails under the planted hip
// instead of skating the same distance as the racket.
export function footTransfer(shift: THREE.Vector3, foot: -1 | 1) {
  const span = Math.hypot(shift.x, shift.z);
  const lead = THREE.MathUtils.smoothstep(shift.x + 0.07, -0.16, 0.16);
  const spread = THREE.MathUtils.clamp(0.12 - shift.y, 0.08, 0.39);
  const travel = THREE.MathUtils.lerp(
    Math.max(0, span - spread),
    span + Math.min(span * 0.25, spread * 0.52),
    foot === 1 ? lead : 1 - lead
  );
  return new THREE.Vector3(shift.x, 0, shift.z).multiplyScalar(
    travel / Math.max(0.0001, span)
  );
}
