export const LANDING_PUFF_LIMIT = 8;
export function landingPuffCount(wasAirborne, r, reduced = false) {
  if (reduced || !wasAirborne || r.airborne !== false || r.retired || r.finished || r.disconnected ||
      r.rollTime > 0 || !Number.isFinite(r.landingImpact) || r.landingImpact < .27 ||
      !Number.isFinite(r.speed) || r.speed < 4) return 0;
  return Math.min(LANDING_PUFF_LIMIT, 2 + 2 * Math.floor(r.landingImpact * 3));
}
export function landingPuffPose(r, index) {
  const halfWidth = (r.bodyWidth || 1.27) * .46, rear = (r.bodyLength || 2) * .37;
  const side = index % 2 ? 1 : -1, scatter = side * (.24 + Math.floor(index / 2) * .15);
  const s = Math.sin(r.yaw), c = Math.cos(r.yaw), backflow = Math.min(2.2, r.speed * .07);
  return [r.x + c * halfWidth * side - s * rear, (r.groundY || 0) + .09,
    r.z - s * halfWidth * side - c * rear, c * scatter - s * backflow,
    .30 + (index % 3) * .11, -s * scatter - c * backflow];
}
