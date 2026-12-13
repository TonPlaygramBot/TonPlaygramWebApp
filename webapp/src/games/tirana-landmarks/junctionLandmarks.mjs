// OpenStreetMap contributors, ODbL 1.0: anchor from the complete Karl Topia
// loop (not the mean of individual way 549166142's west-only vertices).
// The circular landscaping profile is a photo-informed visual estimate.
export const ZOGU_I_ZI = Object.freeze({
  x:-1204.24,z:-615.04,radius:23,poolRadius:11,
  roadWays:['37229363','548351119','549125847','549166140','549166141','549166142','736331978'],
  source:'https://www.iknshpk.al/en/surveillance-reconception-fountain-zogu-i-zi-tirana',
  photo:'https://www.flickr.com/photos/thetaipanofhongkong/54841213439'
});

export const GARDEN_BUILDING = Object.freeze({
  x:-1092,z:72,
  // Only dress the mapped 24/16-storey tower parts and four-storey podiums;
  // 889954218 is the redundant low outline, not an extra visible facade.
  levels:Object.freeze({'889954219':24,'889954220':16,'889954860':4,'959099624':4}),
  source:'https://nova.al/en/projects/completed-projects-hidden/34-tirana-garden-building',
  photo:'https://duashpi.al/en/property/69b9472cea7bc2e6f108f3e3/apartment-212-for-sale-at-tirana-garden-building.html'
});

// Shared by the marker and the renderer. A single OSM way is just an arc.
// A partial ring or a nearby carriageway must never create a floating island.
const ways = new Set(ZOGU_I_ZI.roadWays);
export function karlTopiaIsland(world) {
  const arcs = world.roads.filter(r => ways.has(r.way) &&
    r.tags?.junction === 'roundabout' && r.nodeA != null && r.nodeB != null);
  if (new Set(arcs.map(r => r.way)).size !== ways.size) return null;
  const byStart = new Map(arcs.map(r => [r.nodeA, r]));
  if (byStart.size !== arcs.length) return null;
  const used = new Set();
  let edge = arcs[0], x = 0, z = 0, area2 = 0;
  while (edge && !used.has(edge.nodeA)) {
    const {a, b} = edge, cross = a[0]*b[1] - b[0]*a[1];
    used.add(edge.nodeA);
    area2 += cross;
    x += (a[0]+b[0])*cross;
    z += (a[1]+b[1])*cross;
    edge = byStart.get(edge.nodeB);
    if (!edge || edge.a[0] !== b[0] || edge.a[1] !== b[1]) return null;
  }
  if (edge !== arcs[0] || used.size !== arcs.length || !Number.isFinite(area2) || Math.abs(area2) < 1) return null;
  x /= 3*area2; z /= 3*area2;
  let inside = false;
  for (const {a,b} of arcs) {
    if ((a[1] > z) !== (b[1] > z) && x < (b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) inside = !inside;
  }
  if (!inside) return null;
  // The larger apron fits inside the grass way 457941832. Recheck all
  // gameplay roads so changes to the underlying network fail closed.
  const radius = ZOGU_I_ZI.radius;
  for (const r of world.roads) {
    if (r.bridge || r.tunnel) continue;
    const {a,b} = r, limit = radius + 2 + (Number.isFinite(r.w) && r.w > 0 ? r.w : 8)/2;
    if (Math.min(a[0],b[0]) > x+limit || Math.max(a[0],b[0]) < x-limit ||
        Math.min(a[1],b[1]) > z+limit || Math.max(a[1],b[1]) < z-limit) continue;
    const dx = b[0]-a[0], dz = b[1]-a[1];
    const u = Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1)));
    if (Math.hypot(x-a[0]-dx*u,z-a[1]-dz*u) < limit) return null;
  }
  return {x,z,radius};
}
