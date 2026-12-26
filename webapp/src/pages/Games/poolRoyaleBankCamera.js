import { Box3, Vector3 } from 'three';

// Ask the existing cushion/ball ray caster for a second leg starting just
// inside the cushion. This is a camera hint, never part of rules or physics.
export function predictPoolRoyaleRebound(first, cue, balls, cast, radius) {
  const { impact, railNormal, cueDir } = first;
  if (!railNormal || !cueDir || !impact || !cue?.pos) return null;
  const origin = impact.clone().addScaledVector(railNormal, radius * 0.01);
  const rebound = cast({ active: true, pos: origin }, cueDir, balls.filter(b => b !== cue));
  return {
    points: [cue.pos.clone(), impact.clone(), rebound.targetBall?.pos.clone() ?? rebound.impact],
    targetId: rebound.targetBall?.id ?? null
  };
}

// The automatic cut must use the same authored rig as the break. An explicit
// 2D selection belongs to the player; recorded playback owns its own camera.
export function selectPoolRoyaleImpactView(rebound, replayActive) {
  if (!rebound || replayActive) return null;
  return rebound.keepFullTable ? 'top' : 'rail';
}

// Measure the fitted model, not the conservative transformed accessor AABB.
// This is called only when table/world scale changes, never per frame.
export function measurePoolRoyaleRailContext(table, scale) {
  if (!Number.isFinite(scale) || scale <= 0) return [];
  const fitted = table?.children?.find(o => o.userData?.poolRoyaleExternalTableRoot);
  if (!fitted) return [];
  fitted.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(fitted, true);
  if (box.isEmpty() || ![box.min.x, box.min.z, box.max.x, box.max.z, box.max.y].every(Number.isFinite)) return [];
  return [box.min.x, box.max.x].flatMap(x => [box.min.z, box.max.z].map(z => ({
    x: x / scale, y: z / scale, worldY: box.max.y
  })));
}

// Camera-only framing for a confirmed cue-first rail shot. Retain the
// authored opening-rail angle, side and lens. Track the actual object
// contact only when its identity is known; unconfirmed paths keep
// the existing rail camera.
export function framePoolRoyaleRailFollow(points, {
  anchor, aspect, radius, scale, cuePoint, targetPoint, contact = false, tableContext = []
}) {
  const valid = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
  const valid3 = p => valid(p) && Number.isFinite(p?.z);
  if (!Array.isArray(points) || points.length < 3 || !points.every(valid) ||
      !valid3(anchor?.position) || !valid3(anchor?.target) ||
      !Number.isFinite(anchor?.fov) || anchor.fov <= 0 || anchor.fov >= 180 ||
      ![aspect, radius, scale].every(v => Number.isFinite(v) && v > 0) ||
      !valid(targetPoint)) return null;
  const offset = anchor.position.clone().sub(anchor.target);
  const rigDistance = offset.length();
  if (!(rigDistance > 0)) return null;
  const back = offset.divideScalar(rigDistance);
  const right = new Vector3(back.z, 0, -back.x);
  if (back.y <= 0 || right.lengthSq() < 1e-6) return null;
  right.normalize();
  const up = back.clone().cross(right);
  // Before contact, include the predicted cushion path as well as live balls.
  // From actual contact onward, track the moving object, retaining the cue.
  const visible = contact ? [targetPoint] : [...points, targetPoint];
  if (valid(cuePoint)) visible.push(cuePoint);
  const xs = visible.map(p => p.x);
  const zs = visible.map(p => p.y);
  const midX = (Math.min(...xs) + Math.max(...xs)) * .5;
  const midZ = (Math.min(...zs) + Math.max(...zs)) * .5;
  const x = contact ? midX * .65 + targetPoint.x * .35 : midX;
  const z = contact ? midZ * .65 + targetPoint.y * .35 : midZ;
  // Keep a substantial part of the opening rail composition in view. The
  // actual object still pulls the camera immediately, but the fixed anchor
  // limits panning so the remaining table context is not lost.
  const desired = new Vector3(x * scale, anchor.target.y, z * scale);
  const target = anchor.target.clone().lerp(desired, contact ? .56 : .42);
  const tanY = Math.tan(anchor.fov * Math.PI / 360);
  const tanX = tanY * aspect;
  const margin = radius * scale * 2.5;
  const delta = new Vector3();
  // Keep at least the authored opening-camera distance. Only pull back when
  // the path or a narrow viewport requires it; never introduce a new zoom-in.
  let distance = rigDistance;
  for (const p of visible) {
    delta.set(p.x * scale - target.x, 0, p.y * scale - target.z);
    const depth = delta.dot(back) + margin;
    distance = Math.max(distance,
      depth + (Math.abs(delta.dot(right)) + margin) / (tanX * .82),
      depth + (Math.abs(delta.dot(up)) + margin) / (tanY * .75));
  }
  // In landscape the opening broadcast keeps the table in frame; keep
  // its rail context when following the object. Portrait must prioritize
  // ball size, so preserve table depth without forcing the wide near edge
  // to fit horizontally.
  if (Array.isArray(tableContext)) for (const p of tableContext.filter(valid)) {
    delta.set(p.x * scale - target.x,
      Number.isFinite(p.worldY) ? p.worldY - target.y : 0,
      p.y * scale - target.z);
    const depth = delta.dot(back) + radius * scale;
    distance = Math.max(distance, depth + (Math.abs(delta.dot(up)) + radius * scale) / (tanY * .92));
    if (aspect >= 1) {
      distance = Math.max(distance, depth + (Math.abs(delta.dot(right)) + radius * scale) / (tanX * .91));
    }
  }
  if (!Number.isFinite(distance)) return null;
  return { position: target.clone().addScaledVector(back, distance), target, fov: anchor.fov };
}
