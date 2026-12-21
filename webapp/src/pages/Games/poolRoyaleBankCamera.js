import { Vector3 } from 'three';

const MAX_CAMERA_CUSHIONS = 3;

// A camera hint only: the existing guide raycaster must find an object ball
// after up to three cushions. A miss or a pocket without an object is not a
// reason to override the ordinary shot camera.
export function predictPoolRoyaleRebound(first, cue, balls, cast, radius) {
  if (!first?.railNormal || !cue?.pos) return null;
  const points = [cue.pos.clone()];
  const remaining = balls.filter(ball => ball !== cue);
  let segment = first;
  for (let cushion = 0; cushion < MAX_CAMERA_CUSHIONS; cushion += 1) {
    const { impact, railNormal, cueDir } = segment;
    if (!impact || !railNormal || !cueDir) return null;
    points.push(impact.clone());
    const origin = impact.clone().addScaledVector(railNormal, radius * 0.01);
    segment = cast({ active: true, pos: origin }, cueDir, remaining);
    if (segment?.targetBall) {
      points.push(segment.targetBall.pos.clone());
      return { points, targetId: segment.targetBall.id };
    }
    if (!segment?.railNormal || !Number.isFinite(segment.tHit) || segment.tHit <= radius * 0.02) return null;
  }
  return null;
}

// Reframe with the opening-break broadcast lens and orientation. Zoom out
// along that same high, oblique sightline as needed, not straight overhead.
export function framePoolRoyaleRebound(points, { anchor, aspect, radius, scale, extras = [] }) {
  if (!anchor?.position || !anchor?.target || !(aspect > 0 && radius > 0 && scale > 0)) return null;
  const valid = point => Number.isFinite(point?.x) && Number.isFinite(point?.y);
  const route = points.filter(valid);
  if (route.length < 3) return null;
  const back = anchor.position.clone().sub(anchor.target);
  const rigDistance = back.length();
  if (!(rigDistance > 0) || !(anchor.fov > 0 && anchor.fov < 180)) return null;
  back.divideScalar(rigDistance);
  const screenRight = new Vector3(back.z, 0, -back.x).normalize();
  if (screenRight.lengthSq() < 1e-6 || back.y <= 0) return null;
  const screenUp = back.clone().cross(screenRight);
  const xs = route.map(point => point.x);
  const zs = route.map(point => point.y);
  const target = new Vector3(
    (Math.min(...xs) + Math.max(...xs)) * 0.5 * scale,
    anchor.target.y,
    (Math.min(...zs) + Math.max(...zs)) * 0.5 * scale
  );
  const tanY = Math.tan(anchor.fov * Math.PI / 360);
  const tanX = tanY * aspect;
  const clearance = radius * scale * 2.5;
  const delta = new Vector3();
  let distance = rigDistance * 0.76;
  for (const point of [...route, ...extras.filter(valid)]) {
    delta.set(point.x * scale - target.x, 0, point.y * scale - target.z);
    // Include a ball-sized margin at each point, including the closest depth.
    const minDepth = delta.dot(back) + clearance;
    distance = Math.max(
      distance,
      minDepth + (Math.abs(delta.dot(screenRight)) + clearance) / (tanX * 0.82),
      minDepth + (Math.abs(delta.dot(screenUp)) + clearance) / (tanY * 0.75)
    );
  }
  return { position: target.clone().addScaledVector(back, distance), target, fov: anchor.fov };
}
