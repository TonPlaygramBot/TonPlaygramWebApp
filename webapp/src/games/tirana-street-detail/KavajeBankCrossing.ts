import type { Decal } from './roadDetailCore.mjs';

// © OpenStreetMap contributors (ODbL). Crossing nodes in nodeZebraData.mjs
// sit 1–1.6 m off the baked road centreline. Preserve that road and use its
// exact intersections with the existing north–south path, either side of
// the cycle median. Both sets of bars stop inside the white road edges.
// Red surfacing and white paint: IrdiIs, Panoramax, 13 Feb 2026, CC BY-SA 4.0
// https://panoramax.openstreetmap.fr/#focus=pic&pic=ce710668-bb9d-46b1-9313-006a216bb5ab
// Width and stripe pitch are artistic estimates, not measured dimensions.
const beds = [
  { node: '14323223990', x: -228.73, z: -78.08, slope: 0.05 },
  { node: '4546765758', x: -228.61, z: -65.99, slope: -0.004 }
];
const depth = 2.8;
type Road = { a: readonly number[]; b: readonly number[]; name?: string; w: number; walk?: boolean };
const matches = (road: Road, x: number, z: number) =>
  road.a[0] === x && road.a[1] === z && road.w === 6.2 && road.name === 'Rruga e Kavajës';

// Extend only this renderer's material batches. The key groups a bed with
// all its bars in nearbySignals. It never registers a simulation signal.
export function addBankCrossings(paint: Map<string, Decal[]>, roads: readonly Road[]) {
  for (const { node, x, z, slope } of beds) {
    if (!roads.some((road) => matches(road, x, z))) continue;
    if (!roads.some((road) => road.walk && road.a[0] === x && road.a[1] === z)) continue;
    if (
      ['crossing-bed', 'mapped-zebra', 'stop', 'zebra'].some((kind) =>
        paint.get(kind)?.some((p) => Math.abs(p.x - x) < 2 && Math.abs(p.z - z) < 3.4)
      )
    )
      continue;

    const yaw = Math.PI / 2 - Math.atan(slope);
    const signal = 'career-kavaje-' + node;
    function add(kind: string, offset: number, w: number, d: number) {
      const batch = paint.get(kind) ?? [];
      batch.push({
        kind,
        x: x + offset * Math.cos(yaw),
        z: z - offset * Math.sin(yaw),
        yaw,
        w,
        d,
        signal,
        evidence: 'osm-node:' + node
      });
      paint.set(kind, batch);
    }
    add('crossing-bed', 0, 5.36, depth);
    for (let i = 0; i < 6; i++) add('zebra', (i - 2.5) * 0.94, 0.44, depth - 0.14);
  }
}

// Both outgoing segments start a dash one metre from the footpath. Clip
// only that dash's near endpoint, retaining the original far end and phase.
// roadDashGeometry adds a 10 cm cap to each end.
export function trimBankDash(road: Road, a: number[], b: number[]) {
  if (road.name !== 'Rruga e Kavajës') return;
  for (const { x, z, slope } of beds) {
    if (!matches(road, x, z)) continue;
    const dist = (p: number[]) => Math.abs(p[0] - x + slope * (p[1] - z)) / Math.hypot(1, slope);
    const start = dist(a),
      end = dist(b),
      limit = depth / 2 + 0.11;
    if (start >= limit || end <= limit) return;
    const t = (limit - start) / (end - start);
    a[0] += t * (b[0] - a[0]);
    a[1] += t * (b[1] - a[1]);
  }
}
