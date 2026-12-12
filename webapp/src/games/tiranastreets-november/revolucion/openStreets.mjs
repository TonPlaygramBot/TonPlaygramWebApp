// Surface navigation for Free Protest. Source geometry is the same central
// street snapshot used by the rendered roads and ambient traffic.
import { WORLD } from '../shared/centralWorld.mjs';
import { inside } from '../../tirana-city-completion/placementCore.mjs';

const cellSize = 16;
const tile = x => Math.floor(x / cellSize);
const key = (x, z) => x * 65536 + z;
const empty = [];
const body = .85; // clearance between navigable centres and mapped walls
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Bucket by the expanded bounds so moving a player only visits one cell.
function index() {
  const cells = new Map();
  function add(item, x0, z0, x1, z1, pad) {
    for (let x = tile(x0 - pad); x <= tile(x1 + pad); x++) {
      for (let z = tile(z0 - pad); z <= tile(z1 + pad); z++) {
        const id = key(x, z);
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(item);
      }
    }
  }
  return { add, at: (x, z) => cells.get(key(tile(x), tile(z))) || empty };
}

function gapSq(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2;
}

// Segment/segment distance, avoiding temporary point arrays inside the
// clearance pass. Degenerate endpoints and collinear runs use the same gaps.
function segments(ax, az, bx, bz, cx, cz, dx, dz) {
  if (((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) * ((bx - ax) * (dz - az) - (bz - az) * (dx - ax)) < 0 &&
    ((dx - cx) * (az - cz) - (dz - cz) * (ax - cx)) * ((dx - cx) * (bz - cz) - (dz - cz) * (bx - cx)) < 0)
    return 0;
  return Math.min(gapSq(ax, az, cx, cz, dx, dz), gapSq(bx, bz, cx, cz, dx, dz), gapSq(cx, cz, ax, az, bx, bz), gapSq(dx, dz, ax, az, bx, bz));
}

function clearance() {
  const grid = index();
  function add(p, water = 0) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of p) {
      x0 = Math.min(x, x0);
      z0 = Math.min(z, z0);
      x1 = Math.max(x, x1);
      z1 = Math.max(z, z1);
    }
    grid.add({ p, water, x0, z0, x1, z1, mark: 0 }, x0, z0, x1, z1, water / 2);
  }
  for (const b of WORLD.buildings) add(b.p);
  for (const w of WORLD.water) add(w.line || w, w.width || 0);
  let serial = 0;
  return ({ a: [ax, az], b: [bx, bz], bridge }, radius) => {
    serial++;
    // Keep body clearance even on the narrowest passable lane.
    // Segment ends in the source can extend into a neighbouring tile
    // beyond the coverage of its building footprints. Clip there too.
    const pad = radius + body;
    const [west, north, east, south] = WORLD.bounds;
    let gap = Math.min(pad, Math.min(ax, bx) - west, east - Math.max(ax, bx), Math.min(az, bz) - north, south - Math.max(az, bz));
    if (gap < body + .65) return 0;
    const x0 = Math.min(ax, bx) - pad, z0 = Math.min(az, bz) - pad;
    const x1 = Math.max(ax, bx) + pad, z1 = Math.max(az, bz) + pad;
    for (let x = tile(x0); x <= tile(x1); x++)
      for (let z = tile(z0); z <= tile(z1); z++) {
        for (const o of grid.at(x * cellSize, z * cellSize)) {
          if (o.mark === serial || (o.water && bridge)) continue;
          o.mark = serial;
          const h = o.water / 2;
          if (o.x0 - h > x1 || o.z0 - h > z1 || o.x1 + h < x0 || o.z1 + h < z0) continue;
          const p = o.p;
          if (!h && inside(ax, az, p)) return 0;
          for (let i = h ? 1 : 0, j = h ? 0 : p.length - 1; i < p.length; j = i++) {
            const d = segments(ax, az, bx, bz, p[j][0], p[j][1], p[i][0], p[i][1]);
            if (d < (gap + h) ** 2) gap = Math.sqrt(d) - h;
            if (gap < body + .65) return 0;
          }
        }
      }
    return gap - body;
  };
}

const contains = (segment, p) => gapSq(p.x, p.z, segment.a.x, segment.a.z, segment.b.x, segment.b.z) <= segment.radius ** 2 + 1e-6;

function parking(roads, lanes) {
  const spots = [];
  for (const r of roads) {
    if (r.walk || r.bridge || r.radius < 2.3 || r.length < 8) continue;
    const { a, dx, dz, length } = r;
    const offset = (r.radius - .8) / length;
    for (let along = length / 2 % 85; along < length; along += 85) {
      if (along < 3 || length - along < 3) continue;
      const x = a.x + dx * along / length - dz * offset, z = a.z + dz * along / length + dx * offset;
      if (lanes.some(l => gapSq(x, z, l.a.x, l.a.z, l.b.x, l.b.z) < 13 ** 2)) continue;
      if (spots.some(p => (x - p.x) ** 2 + (z - p.z) ** 2 < 82 ** 2)) continue;
      spots.push({ x, z, y: .11, yaw: Math.atan2(-dx, -dz) });
    }
  }
  return spots;
}

// A shared endpoint makes a turn. Link the network to the authored paths
// only where a player can actually step from one surface onto the other.
export function createStreets(corridors, lanes) {
  const safe = clearance(), nodes = new Map(), roads = [], grid = index();
  function node([x, z]) {
    const id = Math.round(x * 100) * 1e6 + Math.round(z * 100);
    if (!nodes.has(id)) nodes.set(id, { x, z, edges: [], cost: Infinity });
    return nodes.get(id);
  }
  function add(source, radius) {
    const width = safe(source, radius);
    if (!width) return;
    const a = node(source.a), b = node(source.b), length = distance(a, b);
    if (length < .03) return;
    const { name, bridge, walk } = source;
    const r = { a, b, name, bridge, walk, length, radius: width, dx: b.x - a.x, dz: b.z - a.z };
    a.edges.push(r);
    b.edges.push(r);
    roads.push(r);
  }
  for (const r of WORLD.roads) add(r, r.w * .5 + (r.walk ? .2 : .7));

  // Open paving around the square is a polygon in the original map.
  // A short fan of overlapping, clearance-tested paths fills its centre.
  for (const b of [[-84, -98], [-85, -50], [-79, -19], [-37, -18], [3, -34], [0, -82], [-36, -115]]) {
    add({ a: [-42, -64], b, walk: true, name: 'Sheshi Skënderbej' }, 23);
  }

  // Cache a route back to the authored network for every reachable point.
  // Disconnected service alleys cannot trap a walker behind a building.
  const queue = [];
  for (const n of nodes.values()) {
    if (corridors.some(e => contains(e, n))) {
      n.cost = 0;
      n.queued = true;
      n.exit = {x:n.x,z:n.z};
      queue.push(n);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i];
    n.queued = false;
    for (const edge of n.edges) {
      const other = n === edge.a ? edge.b : edge.a;
      const cost = n.cost + edge.length;
      if (cost >= other.cost) continue;
      other.cost = cost;
      other.exit = n.exit;
      if (!other.queued) {
        queue.push(other);
        other.queued = true;
      }
    }
  }
  // Only the scalar distance and first crossing are needed by the HUD.
  // Drop temporary adjacency lists before retaining the surface index.
  for (const n of nodes.values()) n.edges = null;

  const active = roads.filter(r => Number.isFinite(r.a.cost));
  for (const r of active) {
    const { a, b, radius } = r;
    grid.add(r, Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z), radius + 2);
  }

  function nearest(p, fromX = p.x, fromZ = p.z, limitSq = Infinity) {
    let road, gap = Infinity, x = p.x, z = p.z;
    for (const r of grid.at(p.x, p.z)) {
      const { a, dx, dz, length, radius } = r;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (length * length)));
      const rx = p.x - a.x - t * dx, rz = p.z - a.z - t * dz;
      const d = Math.sqrt(rx * rx + rz * rz);
      if (d - radius >= gap) continue;
      const correction = Math.max(0, d - radius) / (d || 1);
      const px = p.x - rx * correction, pz = p.z - rz * correction;
      if ((px - fromX) ** 2 + (pz - fromZ) ** 2 > limitSq) continue;
      gap = d - radius;
      x = px;
      z = pz;
      road = r;
    }
    if (!road) return null;
    return { x, z, y: road.bridge ? .18 : road.walk ? .08 : .11, name: road.name, gap };
  }

  function route(p) {
    let best = Infinity, next, stride = 0;
    for (const r of grid.at(p.x, p.z)) {
      if (!contains(r, p)) continue;
      for (const node of [r.a, r.b]) {
        const leg = distance(p, node), total = leg + node.cost;
        if (total > best + 1e-6 || (Math.abs(total - best) < 1e-6 && leg <= stride)) continue;
        next = node;
        best = total;
        stride = leg;
      }
    }
    return next ? { next, distance: best, exit: next.exit } : null;
  }
  return { nearest, route, parking: parking(active, lanes) };
}
