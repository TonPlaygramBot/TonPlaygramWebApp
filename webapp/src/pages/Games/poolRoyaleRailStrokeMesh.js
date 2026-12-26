import { Matrix4, Ray, Triangle, Vector3 } from 'three';

const RAIL_SURFACE = /^(?:cushion_(?:long|short)|frame|pocket_(?:corner|side)_holder|bevel_[123]|diamonds)$/;
const EPS = 1e-15;
// Size the index cells to the measured table span. The game uses world
// units tens of times larger than the metre-scale source model; a fixed
// .075 world-unit grid allocates hundreds of thousands of tiny empty bins.
const CELL_TO_SHORT_SPAN = .058;
const clamp01 = n => Math.max(0, Math.min(1, n));

// Closest segments, including an interior/stationary endpoint and parallel case.
function segmentDistanceSquared(p, q, a, b, tmp) {
  const { u, v, w, delta } = tmp;
  u.subVectors(q, p);
  v.subVectors(b, a);
  w.subVectors(p, a);
  const uu = u.lengthSq(), vv = v.lengthSq(), uv = u.dot(v), uw = u.dot(w), vw = v.dot(w);
  let s = 0, t = 0;
  if (uu <= EPS) t = vv <= EPS ? 0 : clamp01(vw / vv);
  else if (vv <= EPS) s = clamp01(-uw / uu);
  else {
    const den = uu * vv - uv * uv;
    if (den > EPS) s = clamp01((uv * vw - uw * vv) / den);
    t = (uv * s + vw) / vv;
    if (t < 0) { t = 0; s = clamp01(-uw / uu); }
    if (t > 1) { t = 1; s = clamp01((uv - uw) / uu); }
  }
  return delta.copy(w).addScaledVector(u, s).addScaledVector(v, -t).lengthSq();
}

/** Lazily index the actual mounted Showood playing surfaces in table-local space.
 * The six projected cushion boxes are useful for ordinary aim, but include air
 * at jaws and miss taller pocket hardware. Use the full rendered mesh for any
 * otherwise blocked shot on this measured table. */
export function createPoolRoyaleRailStrokeCheck(table, surface, clothY) {
  let index;
  let ready = false;
  let cellSize;
  const grid = value => Math.floor(value / cellSize);
  const end = new Vector3();
  let top = -Infinity, queryId = 0;
  const start = new Vector3(), direction = new Vector3(), tip = new Vector3();
  const hit = new Vector3(), nearest = new Vector3(), ray = new Ray();
  const tmp = { u:new Vector3(), v:new Vector3(), w:new Vector3(), delta:new Vector3() };
  const skin = .0005;

  function build() {
    if (!surface) return false;
    table.updateWorldMatrix(true, true);
    const local = new Matrix4().copy(table.matrixWorld).invert();
    const transform = new Matrix4();
    const cells = new Map();
    const records = [];
    let loX = Infinity, hiX = -Infinity, loZ = Infinity, hiZ = -Infinity;
    let cushionCount = 0;
    surface.traverse(mesh => {
      const points = mesh.geometry?.attributes?.position;
      if (!mesh.isMesh || !mesh.visible || !points || !RAIL_SURFACE.test(mesh.name)) return;
      if (/^cushion_/.test(mesh.name)) cushionCount += 1;
      transform.multiplyMatrices(local, mesh.matrixWorld);
      const indices = mesh.geometry.index;
      const length = indices?.count ?? points.count;
      const get = i => new Vector3().fromBufferAttribute(points, indices ? indices.getX(i) : i).applyMatrix4(transform);
      for (let i = 0; i < length; i += 3) {
        const a=get(i), b=get(i+1), c=get(i+2);
        const hiY = Math.max(a.y, b.y, c.y);
        if (hiY < clothY) continue; // the legs are not part of this cue sweep
        const triangle = new Triangle(a,b,c);
        if (triangle.getArea() <= EPS) continue;
        top = Math.max(top, hiY);
        records.push({ triangle, hiY, loY: Math.min(a.y,b.y,c.y), queryId: 0 });
        loX = Math.min(loX,a.x,b.x,c.x);
        hiX = Math.max(hiX,a.x,b.x,c.x);
        loZ = Math.min(loZ,a.z,b.z,c.z);
        hiZ = Math.max(hiZ,a.z,b.z,c.z);
      }
    });
    if (!records.length || cushionCount !== 2) return false;
    const shortSpan = Math.min(hiX-loX, hiZ-loZ);
    if (!Number.isFinite(shortSpan) || shortSpan <= EPS) return false;
    cellSize = shortSpan * CELL_TO_SHORT_SPAN;
    for (const record of records) {
      const {a,b,c} = record.triangle;
      const x0=grid(Math.min(a.x,b.x,c.x)), x1=grid(Math.max(a.x,b.x,c.x));
      const z0=grid(Math.min(a.z,b.z,c.z)), z1=grid(Math.max(a.z,b.z,c.z));
      for (let x=x0;x<=x1;x++) for (let z=z0;z<=z1;z++) {
        const key = `${x},${z}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(record);
      }
    }
    index = cells;
    return true;
  }

  return (pose, profile) => {
    if (!ready) { ready = true; build(); }
    if (!index) return false; // fail closed on an unrecognized/missing mesh
    tip.set(pose.tip.x, pose.tip.y, pose.tip.z);
    direction.set(pose.back.x, pose.back.y, pose.back.z).sub(tip);
    const length = direction.length();
    if (!(length > 0)) return false;
    direction.divideScalar(length);
    for (const { from, to, radius } of profile(length)) {
      let lo = from, hi = to + Math.max(0, pose.pull ?? 0);
      const r = radius + skin;
      // On an elevated stroke the long rear shaft is high above every rail.
      // Clip only that analytically empty range before querying the grid.
      const nearTop = (top + r - tip.y);
      if (direction.y > EPS) hi = Math.min(hi, nearTop / direction.y);
      else if (direction.y < -EPS) lo = Math.max(lo, nearTop / direction.y);
      else if (nearTop < 0) continue;
      if (hi < lo) continue;
      const sweep = hi - lo;
      start.copy(tip).addScaledVector(direction, lo);
      end.copy(start).addScaledVector(direction, sweep);
      const x0=grid(Math.min(start.x,end.x)-r), x1=grid(Math.max(start.x,end.x)+r);
      const z0=grid(Math.min(start.z,end.z)-r), z1=grid(Math.max(start.z,end.z)+r);
      const y0=Math.min(start.y,end.y)-r, y1=Math.max(start.y,end.y)+r;
      queryId += 1;
      ray.set(start, direction);
      const r2 = r ** 2;
      for (let x=x0;x<=x1;x++) for (let z=z0;z<=z1;z++) {
        const cell=index.get(`${x},${z}`);
        if (!cell) continue;
        for (const record of cell) {
          if (record.queryId === queryId || record.hiY < y0 || record.loY > y1) continue;
          record.queryId = queryId;
          const { triangle } = record;
          if (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, hit) &&
            hit.distanceToSquared(start) <= sweep ** 2) return false;
          if (triangle.closestPointToPoint(start, nearest).distanceToSquared(start) <= r2 ||
              triangle.closestPointToPoint(end, nearest).distanceToSquared(end) <= r2 ||
              segmentDistanceSquared(start, end, triangle.a, triangle.b, tmp) <= r2 ||
              segmentDistanceSquared(start, end, triangle.b, triangle.c, tmp) <= r2 ||
              segmentDistanceSquared(start, end, triangle.c, triangle.a, tmp) <= r2) return false;
        }
      }
    }
    return true;
  };
}
