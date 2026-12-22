// Presentation only: use authoritative roll samples and impact vectors as input.
// World coordinates may stretch the two horizontal axes for portrait framing.
export const BOWLING_PIN_PROFILE = Object.freeze([
  [.08,0],[.114,.04],[.156,.17],[.171,.29],[.148,.41],[.091,.53],
  [.069,.58],[.071,.621],[.066,.643],[.064,.666],[.066,.689],[.078,.74],
  [.099,.79],[.082,.84],[.039,.89],[0,.90]
].map(Object.freeze));

const unit = (t) => Math.max(0, Math.min(1, t));

export function buildBowlingBallRoll(samples, { xScale, zScale, radius }) {
  if (!samples?.length) return [];
  if (!Number.isFinite(xScale) || !Number.isFinite(zScale) || !Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('Invalid displayed bowling ball dimensions');
  }
  const rotations = [[0, 0, 0, 1]];
  for (let i = 1; i < samples.length; i++) {
    const previous = samples[i-1], next = samples[i];
    const dx = (next.x - previous.x) * xScale;
    const dz = (next.z - previous.z) * zScale;
    const length = Math.hypot(dx, dz);
    const [x, y, z, w] = rotations[i-1];
    if (!(length > 1e-8)) { rotations.push([x, y, z, w]); continue; }
    // Contact normal × tangent displacement. Compose world-space delta with
    // the previous sample so hooks and post-contact redirects remain visible.
    const halfAngle = length / radius * .5;
    const s = Math.sin(halfAngle) / length, c = Math.cos(halfAngle);
    const ax = dz * s, az = -dx * s;
    const q = [ax*w + c*x - az*y, c*y + az*x - ax*z, az*w + c*z + ax*y, c*w - ax*x - az*z];
    const magnitude = Math.hypot(...q);
    rotations.push(q.map((component) => component / magnitude));
  }
  return rotations;
}

export function bowlingPinDirection(event, { xScale, zScale }) {
  const rawX = event.dx * xScale, rawZ = event.dz * zScale;
  const magnitude = Math.hypot(rawX, rawZ);
  const x = magnitude > 1e-8 && Number.isFinite(magnitude) ? rawX / magnitude : 0;
  const z = magnitude > 1e-8 && Number.isFinite(magnitude) ? rawZ / magnitude : -1;
  return { x, z, axisX: z, axisZ: -x };
}

export function sampleBowlingPinFall(direction, elapsed, fallDuration, profile=BOWLING_PIN_PROFILE, slideDistance=.43) {
  const t = unit(elapsed / Math.max(.001, fallDuration));
  const angle = 1.53 * t*t*(3 - 2*t);
  const slide = slideDistance * (1 - (1-t)**2) * Math.min(1, t*5);
  const sin = Math.sin(angle), cos = Math.cos(angle);
  // Lift by the precise profile contact height instead of sinking the pin's
  // body into the deck while it rotates around its ground-facing axis.
  let supportHeight = 0;
  for (const [radius, height] of profile) {
    supportHeight = Math.max(supportHeight, radius*sin - height*cos);
  }
  return {
    x: direction.x * slide, z: direction.z * slide,
    axisX: direction.axisX, axisZ: direction.axisZ,
    rise: supportHeight, angle
  };
}
