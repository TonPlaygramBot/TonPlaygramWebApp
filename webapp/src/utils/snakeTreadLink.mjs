/**
 * Keep a spiral link entirely in the visible gap between two square treads.
 * Use a conservative projected half-width and thickness so even a sloped,
 * diagonal link cannot extend back over either tread or its number.
 */
export function snakeTreadLink(from, to, fromSize, toSize, width, thickness, clearance = 0.001) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const horizontal = Math.hypot(dx, dz);
  if (!(horizontal > 1e-6)) return null;
  const ux = dx / horizontal, uz = dz / horizontal;
  const edge = size => Math.min(
    Math.abs(ux) > 1e-8 ? (size / 2 + Math.abs(uz) * width / 2 + thickness / 2 + clearance) / Math.abs(ux) : Infinity,
    Math.abs(uz) > 1e-8 ? (size / 2 + Math.abs(ux) * width / 2 + thickness / 2 + clearance) / Math.abs(uz) : Infinity
  );
  const a = edge(fromSize), b = horizontal - edge(toSize);
  if (!(b > a)) return null;
  const point = d => ({x: from.x + ux*d, y: from.y + (to.y-from.y)*d/horizontal, z: from.z+uz*d});
  return {start:point(a), end:point(b), side:{x:-uz,y:0,z:ux}};
}
