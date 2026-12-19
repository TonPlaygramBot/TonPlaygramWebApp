// A closer vertical lens in handset portrait gives the far player the
// intended size without changing the chair, upper/lower-body reach or control
// camera origin. The touch hand is projected back at its own CSS coordinates.
export function resolveMurlanSeatFov(aspect, standardFov) {
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= 0.82) return standardFov;
  // Transition across the wide-portrait range instead of taking a sudden cut
  // in split-screen, on tablets, or while the viewport rotates.
  const u = Math.max(0, (aspect - 0.57) / (0.82 - 0.57));
  const blend = u * u * (3 - 2 * u);
  return 42.7 + (standardFov - 42.7) * blend;
}


// Keep the larger far seat without enlarging wall UI or putting the table’s
// active play under the independent hand-assist/touch layer.
export function resolveMurlanSeatComposition(fov, standardFov) {
  const close = Math.max(0, Math.min(1, (standardFov - fov) / Math.max(standardFov - 42.7, 1)));
  return {
    scoreboardScale: Math.tan(fov * Math.PI / 360) / Math.tan(standardFov * Math.PI / 360),
    scoreboardDrop: 0.48 * close,
    tableCardRetreat: 0.60 * close
  };
}
