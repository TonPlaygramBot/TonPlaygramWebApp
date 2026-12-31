// South return of Bashkia Tiranë, facing the Ministry of Infrastructure.
// © OpenStreetMap contributors, way 175108137 v26 (2026-02-07).
// The doorway is fitted to that arc using Afrora M.'s administration
// entrance photograph (30 Sep 2014), not a surveyed OSM entrance node.
// Share the fit between the facade and the Career interaction. Decline a
// different outline rather than leaving an action at an invisible door.
const arc = [[43.44,25],[45.49,24.89],[46.95,25.29],[48.29,25.96],
  [48.89,26.64],[49.79,27.72],[50.52,29.99]];

export function bashkiaSouthPortal(p) {
  if (p?.length !== 45 || !arc.every(([x,z],i) =>
    p[i] && Math.hypot(p[i][0]-x,p[i][1]-z) < .04)) return;
  const dx = p[6][0]-p[0][0], dz = p[6][1]-p[0][1], length = Math.hypot(dx,dz);
  return { x:p[3][0], z:p[3][1], nx:-dz/length, nz:dx/length };
}
