// © OpenStreetMap contributors (ODbL-1.0) for tags and footprints. Original mesh construction.
const ALI_DEMI_GABLE_ID = '729979417';
const area2 = (p,q,r) => (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
const dist = (p,q) => Math.hypot(p[0]-q[0],p[1]-q[1]);

/** Candidate geometry only. Declines untagged, special or complex footprints.
 * Ridge direction and pitch are original visual estimates, not survey data.
 * Never adjusts source heights, footprints or colliders. Do not mount on
 * accessible rooftops without a separate gameplay/clearance review. */
export function neAliDemiGabledRoof(building, eavesY) {
  if (String(building?.id) !== ALI_DEMI_GABLE_ID || !Number.isFinite(eavesY)) return null;
  if (building.tags?.['roof:shape'] !== 'gabled' || building.tags?.amenity || building.tags?.military ||
      building.part || building.holes?.length || building.special) return null;
  const ring = building.p;
  if (!Array.isArray(ring) || ring.length !== 4 ||
      !ring.every(p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite))) return null;
  const turns = ring.map((p,i) => area2(p,ring[(i+1)%4],ring[(i+2)%4]));
  if (!turns.every(t=>Math.abs(t)>4 && Math.sign(t)===Math.sign(turns[0]))) return null;
  const opposite = Math.min(dist(ring[0],ring[1]),dist(ring[2],ring[3]));
  const cross = Math.min(dist(ring[1],ring[2]),dist(ring[3],ring[0]));
  if (Math.min(opposite,cross)<4 || Math.max(opposite,cross)>35) return null;
  const i = opposite >= cross ? 0 : 1;
  const [a,b,c,d] = Array.from({length:4}, (_,j) => ring[(i+j)%4]);
  const y = eavesY+.02, rise = Math.min(2.4,Math.min(opposite,cross)*.18);
  const e = ([x,z])=>[x,y,z];
  const m = (p,q)=>[(p[0]+q[0])/2,y+rise,(p[1]+q[1])/2];
  const [A,B,C,D] = [a,b,c,d].map(e), U=m(a,d), V=m(b,c);
  const shell = [], gables = [];
  for (const triangle of [[A,B,V],[A,V,U],[U,V,C],[U,C,D]]) {
    if (area2(...triangle.map(v=>[v[0],v[2]])) > 0) triangle.reverse();
    shell.push(...triangle.flat());
  }
  for (const triangle of [[A,U,D],[B,C,V]]) {
    if (turns[0] > 0) triangle.reverse();
    gables.push(...triangle.flat());
  }
  return {shell,gables,rise,
    source:'https://www.openstreetmap.org/way/729979417',
    license:'ODbL-1.0', footprintChanged:false, gameplayHeightChanged:false};
}
