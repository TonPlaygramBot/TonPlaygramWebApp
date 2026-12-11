// Local coordinates of the two decorative overflow animations. Both spill
// onto the outer verge. The path has no dependency on the player or crowd.
export function fountainPoint(t, side, black, out = { x: 0, y: 0, z: 0 }) {
  const y = black ? 3.05 : 3.55;
  out.x = -side * 3.45 * t;
  out.y = y * (1 - t) + .06 * t + 7.85 * t * (1 - t);
  out.z = .22 - 1.65 * t;
  return out;
}

const unit = n => Math.max(0, Math.min(1, n));
export function fountainFrame(time, reduced, black) {
  if (reduced) return { head: 1, tail: 0, splash: 1 };
  const phase = ((time - (black ? .38 : 0)) % 5 + 5) % 5;
  const head = unit((phase - .1) / .95);
  const tail = unit((phase - 3.3) / .95);
  const splash = unit((phase - 1.05) / .18) * unit((4.72 - phase) / .5);
  return { head, tail, splash };
}
