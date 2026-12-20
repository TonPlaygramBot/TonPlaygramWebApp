// Surface navigation for Free Protest. Source geometry is the same central
// street snapshot used by the rendered roads and ambient traffic.
import { cafeWalls, parkHedges } from './parkEdges.mjs';
import { WORLD } from '../shared/centralWorld.mjs';
import { streetLabel } from '../../tirana-street-detail/streetLabels.mjs';
import { inside } from '../../tirana-city-completion/placementCore.mjs';

const cellSize = 16;
const tile = x => Math.floor(x / cellSize);
const key = (x, z) => x * 65536 + z;
const empty = [];
const body = .85; // clearance between navigable centres and mapped walls
const minRadius = .65;
const insetDistance = 1.2;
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
  function add(p, water = 0, isWater = false, hedge = false) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of p) {
      x0 = Math.min(x, x0);
      z0 = Math.min(z, z0);
      x1 = Math.max(x, x1);
      z1 = Math.max(z, z1);
    }
    grid.add({ p, water, isWater, hedge, x0, z0, x1, z1, mark: 0 }, x0, z0, x1, z1, water / 2);
  }
  for (const b of WORLD.buildings) add(b.p);
  for (const w of WORLD.water) add(w.line || w, w.width || 0, true);
  for (const line of [...cafeWalls,...parkHedges]) add(line, .74, false, true);
  let serial = 0;
  const safe = ({ a: [ax, az], b: [bx, bz], bridge }, radius) => {
    serial++;
    // Keep body clearance even on the narrowest passable lane.
    // Segment ends in the source can extend into a neighbouring tile
    // beyond the coverage of its building footprints. Clip there too.
    const pad = radius + body;
    const [west, north, east, south] = WORLD.bounds;
    let gap = Math.min(pad, Math.min(ax, bx) - west, east - Math.max(ax, bx), Math.min(az, bz) - north, south - Math.max(az, bz));
    if (gap < body + minRadius) return 0;
    const x0 = Math.min(ax, bx) - pad, z0 = Math.min(az, bz) - pad;
    const x1 = Math.max(ax, bx) + pad, z1 = Math.max(az, bz) + pad;
    for (let x = tile(x0); x <= tile(x1); x++)
      for (let z = tile(z0); z <= tile(z1); z++) {
        for (const o of grid.at(x * cellSize, z * cellSize)) {
          if (o.mark === serial || o.hedge || (o.water && bridge)) continue;
          o.mark = serial;
          const h = o.water / 2;
          if (o.x0 - h > x1 || o.z0 - h > z1 || o.x1 + h < x0 || o.z1 + h < z0) continue;
          const p = o.p;
          if (!h && inside(ax, az, p)) return 0;
          for (let i = h ? 1 : 0, j = h ? 0 : p.length - 1; i < p.length; j = i++) {
            const d = segments(ax, az, bx, bz, p[j][0], p[j][1], p[i][0], p[i][1]);
            if (d < (gap + h) ** 2) gap = Math.sqrt(d) - h;
            if (gap < body + minRadius) return 0;
          }
        }
      }
    return gap - body;
  };

  // The same footprint grid can test the camera boom. Water, map limits
  // and road boundaries are not walls. Include the near plane in the
  // clearance and check whole edges, including thin facade corners.
  function clear(ax,az,bx,bz,pad,ground) {
    if (ground) {
      const [west,north,east,south] = WORLD.bounds;
      if (bx < west+pad || bz < north+pad || bx > east-pad || bz > south-pad) return false;
    }
    serial++;
    const x0=Math.min(ax,bx)-pad, x1=Math.max(ax,bx)+pad;
    const z0=Math.min(az,bz)-pad, z1=Math.max(az,bz)+pad;
    for (let x=tile(x0);x<=tile(x1);x++) for (let z=tile(z0);z<=tile(z1);z++) {
      for (const o of grid.at(x*cellSize,z*cellSize)) {
        if (o.mark===serial || (!ground && (o.isWater || o.hedge))) continue;
        o.mark=serial;
        const h=o.water/2;
        if (o.x0-h>x1 || o.x1+h<x0 || o.z0-h>z1 || o.z1+h<z0) continue;
        const p=o.p;
        if (ground && !h && inside(bx,bz,p)) return false;
        for (let i=h?1:0,j=h?0:p.length-1;i<p.length;j=i++) {
          if (segments(ax,az,bx,bz,p[j][0],p[j][1],p[i][0],p[i][1])<(pad+h)**2) return false;
        }
      }
    }
    return true;
  }
  return {safe, cameraClear:(ax,az,bx,bz,pad)=>clear(ax,az,bx,bz,pad,false),
    canStep:(ax,az,bx,bz)=>clear(ax,az,bx,bz,.34,true)};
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
  const {safe,cameraClear,canStep} = clearance(), nodes = new Map(), roads = [], grid = index();
  function node([x, z]) {
    const id = Math.round(x * 100) * 1e6 + Math.round(z * 100);
    if (!nodes.has(id)) nodes.set(id, { x, z, edges: [], cost: Infinity });
    return nodes.get(id);
  }
  const nearLane = ([x, z], radius) => lanes.some(l => gapSq(x, z, l.a.x, l.a.z, l.b.x, l.b.z) < radius ** 2);

  // Some road centrelines graze a mapped facade at a bend. Move the
  // shared centre of that bend toward the open side of the carriageway.
  // Every connected leg must still pass the full segment clearance check.
  function inset(point) {
    if (safe({ a: point, b: point }, minRadius)) return point;
    let best = 0, centre = point;
    for (let n = 0; n < 8; n++) {
      const theta = n * Math.PI / 4;
      const q = [point[0] + insetDistance * Math.cos(theta), point[1] + insetDistance * Math.sin(theta)];
      const gap = safe({ a: q, b: q }, 2);
      if (gap > best) {
        best = gap;
        centre = q;
      }
    }
    return centre;
  }

  function add(source, radius) {
    // Resolve the archived endpoints before making a safety inset.
    const name = streetLabel(source);
    let width = safe(source, radius);
    if (!width && !source.walk && !source.bridge && source.w / 2 >= body + minRadius + insetDistance &&
        (nearLane(source.a, 35) || nearLane(source.b, 35))) {
      source = { ...source, a: inset(source.a), b: inset(source.b), walk: true };
      width = safe(source, source.w / 2 - insetDistance - body);
    }
    if (!width) return;
    const a = node(source.a), b = node(source.b), length = distance(a, b);
    if (length < .03) return;
    const { bridge, walk } = source;
    const r = { a, b, name, bridge, walk, length, radius: width, dx: b.x - a.x, dz: b.z - a.z };
    a.edges.push(r);
    b.edges.push(r);
    roads.push(r);
  }
  // Give footways beside gatherings the same verge as the street. A
  // narrow strip between parallel pavements otherwise traps the walker.
  for (const r of WORLD.roads) {
    const verge = !r.walk || nearLane(r.a, 13) || nearLane(r.b, 13) ? .7 : .2;
    add(r, r.w * .5 + verge);
  }

  // Open paving around the square is a polygon in the original map.
  // A short fan of overlapping, clearance-tested paths fills its centre.
  for (const b of [[-84, -98], [-85, -50], [-79, -19], [-37, -18], [3, -34], [0, -82], [-36, -115]]) {
    add({ a: [-42, -64], b, walk: true, name: 'Sheshi Skënderbej' }, 23);
  }

  // The plaza continues past the lane kerbs at Teatri and Bashkia.
  // Parallel footways alone leave a strip of rendered paving that walkers
  // cannot cross. Sample short, overlapping paths from inside each lane,
  // stopping at the mapped plaza edge. Each strip has a direct way back
  // for the compass and uses the same wall and water checks as the roads.
  for (const { a, b, name } of lanes) {
    const span = distance(a, b), dx = (b.x - a.x) / span, dz = (b.z - a.z) / span;
    for (let along = 0; along <= span; along += 3) {
      for (const side of [-1, 1]) {
        const x = a.x + along * dx, z = a.z + along * dz;
        const at = r => [x - side * r * dz, z + side * r * dx];
        const start = at(8);
        const area = WORLD.areas.find(p => inside(start[0], start[1], p));
        if (!area) continue;
        let radius = 8;
        while (radius < 36) {
          const q = at(radius + 1);
          if (!inside(q[0], q[1], area)) break;
          radius++;
        }
        if (radius > 9) add({ a: start, b: at(radius - 1), walk: true, name }, 1.65);
      }
    }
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
      other.via = n;
      if (!other.queued) {
        queue.push(other);
        other.queued = true;
      }
    }
  }
  // Keep one downhill link per node to draw a walking route on demand.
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

  // An overlapping road and footway can meet between two distant graph
  // nodes. Each short span below must fit in a single convex road capsule,
  // so a narrow gap or a building can never be skipped between samples.
  function crosses(a, b) {
    const steps = Math.ceil(distance(a, b) / .25);
    const p = { x: a.x, z: a.z }, q = { x: 0, z: 0 };
    const covers = r => contains(r, p) && contains(r, q);
    for (let i = 1; i <= steps; i++) {
      q.x = a.x + (b.x - a.x) * i / steps;
      q.z = a.z + (b.z - a.z) * i / steps;
      if (!grid.at(p.x, p.z).some(covers)) return false;
      p.x = q.x;
      p.z = q.z;
    }
    return true;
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
    // A foot traveller on a lawn or plaza may be outside every road.
    // Find a visible connection back to the graph, without cutting through
    // the pond or a building. Only queried for directions, never per actor.
    if (!next) {
      const seen = new Set();
      for (let k=0; k<=5 && !next; k++) {
        for (let i=-k;i<=k;i++) for (let j=-k;j<=k;j++) {
          if (Math.max(Math.abs(i),Math.abs(j)) !== k) continue;
          for (const r of grid.at(p.x+i*cellSize,p.z+j*cellSize)) {
            for (const node of [r.a,r.b]) {
              if (seen.has(node)) continue;
              seen.add(node);
              const total = distance(p,node) + node.cost;
              if (total >= best || !canStep(p.x,p.z,node.x,node.z)) continue;
              best = total;
              next = node;
            }
          }
        }
      }
    }
    return next ? { next, distance: best, exit: next.exit } : null;
  }
  // Reuse the clearance-tested grid. Return coordinates only, without
  // leaking graph nodes or allocating a second index for street traffic.
  function lanesAt({x,z}) {
    const lanes = [];
    for (const r of grid.at(x,z)) {
      if (r.walk || r.bridge || r.radius < 3.5 || r.length < 23) continue;
      if (gapSq(x,z,r.a.x,r.a.z,r.b.x,r.b.z) > (r.radius+2)**2) continue;
      lanes.push({
        a:{x:r.a.x,z:r.a.z,y:.11}, b:{x:r.b.x,z:r.b.z,y:.11},
        width:2*(r.radius-.7)
      });
    }
    return lanes;
  }
  return { nearest, route, crosses, lanesAt, cameraClear, canStep, parking: parking(active, lanes) };
}
