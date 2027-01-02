// Offline review queue for newly eligible, height-corrected apartment fronts.
// A mapped use/level count or a distant street photograph does not establish
// a specific entrance, security grille, shutter or planter. Keep these exact
// rows in the survey for review, but out of the baked visual catalog.
export const ENTRANCE_REVIEW_HOLDS = [
  {
    row: ['1210631491', 4, 2, 1],
    source: 'https://www.openstreetmap.org/way/1210631491/history/4',
    reason: 'Seven mapped levels establish height, not door or grille placement. No nearby Panoramax views found in the reviewed search on 2026-12-30.'
  },
  {
    row: ['1241934700', 1, 2, 3, 1],
    source: 'https://panoramax.xyz/#pic=6c53c16e-7662-4bf6-b7e5-b56f81cfe555',
    reason: '2026-02-24 street view supports the upper tiers; it does not resolve the proposed Frederik Shiroka entrance or grilles.'
  }
];

export const WEST_REVIEW_HOLDS = [
  {
    row: ['1241934700', 'dhjetori', [1, 2, 4, 7]],
    source: 'https://panoramax.xyz/#pic=6c53c16e-7662-4bf6-b7e5-b56f81cfe555',
    reason: 'Upper-tier evidence does not establish shutters, shade or planters for all four proposed edges.'
  }
];

// No silent ID-only exclusions. If the geometry-derived row changes or
// disappears, the recorded review decision must be revisited. Unreviewed rows
// still reach the baked-catalog equality checks, so future drift is detected.
export function partitionFacadeRows(rows, holds) {
  const byId = new Map(holds.map(hold => [hold.row[0], hold]));
  if (byId.size !== holds.length) throw new Error('Duplicate facade review hold');
  const bakeable = [], pending = [], seen = new Set();
  for (const row of rows) {
    if (seen.has(row[0])) throw new Error('Duplicate facade survey candidate: ' + row[0]);
    seen.add(row[0]);
    const hold = byId.get(row[0]);
    if (!hold) { bakeable.push(row); continue; }
    if (JSON.stringify(row) !== JSON.stringify(hold.row))
      throw new Error('Facade review geometry changed: ' + row[0]);
    pending.push(row);
    byId.delete(row[0]);
  }
  if (byId.size) throw new Error('Missing facade review candidate: ' + [...byId.keys()].join(', '));
  return { bakeable, pending };
}
