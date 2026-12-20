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

// Orthogonal portrait framing: include all predicted route points and the
// live cue if the bounce deviates. Leave some felt around a short route.
export function framePoolRoyaleRebound(points, { aspect, fov, radius, tableWidth }) {
  const valid = points.filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y));
  if (!valid.length) return null;
  const xs = valid.map(p => p.x);
  const ys = valid.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minZ = Math.min(...ys), maxZ = Math.max(...ys);
  const width = Math.max(tableWidth * 0.62, maxX - minX + radius * 9);
  const depth = maxZ - minZ + radius * 9;
  const height = Math.max(width / Math.max(0.1, aspect), depth) / (2 * Math.tan(fov * Math.PI / 360));
  return { x: (minX + maxX) * 0.5, z: (minZ + maxZ) * 0.5, height };
}
