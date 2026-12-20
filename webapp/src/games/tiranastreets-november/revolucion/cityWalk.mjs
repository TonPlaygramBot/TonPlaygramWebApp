import { createStreets } from './openStreets.mjs';
import { routeFor } from './route.mjs';
import { railFrames, railHit, slideRails } from './railCollision.mjs';
import { toptaniIndex, toptaniPosts } from './toptani.mjs';

// Authored in CityRenderer metres, following the game's centralWorld streets
// and plazas. Each local -Z axis runs down the playable length of the street.
const point = (x, z, y = .11) => ({ x, y, z });
const street = (name, short, x, z, dx, dz, y) =>
  ({ name, short, ...point(x, z, y), yaw: Math.atan2(-dx, -dz) });

export const districts = [
  { name: 'Sheshi Skënderbej', short: 'Skënderbej', ...routeFor(0) },
  street('Bulevardi Dëshmorët e Kombit · Piramida dhe Kullat Binjake', 'Piramida', 89, 500, .208, 1),
  street('Bulevardi Dëshmorët e Kombit · Hotel Dajti dhe Parku Rinia', 'Dajti', 41.85, 270, .207, 1),
  street('Selia e PS dhe Teatri i Kukullave', 'Teatri', -122, 2.3, 1, -.209, .08),
  street('Rruga George W. Bush · Toptani dhe Parlamenti', 'Toptani', 351, 11.9, 1, .596),
  street('Bulevardi Dëshmorët e Kombit · Bashkia dhe rruga e Kalasë', 'Bashkia', 9.25, 99, .207, 1),
  street('Rruga e Durrësit · Ministria e Arsimit', 'Durrësit', -558, -315.25, 1, .463)
];

export function toWorld(index, { x, z, y = 0 }) {
  const d = districts[index], c = Math.cos(d.yaw), s = Math.sin(d.yaw);
  return point(d.x + c * x + s * z, d.z - s * x + c * z, d.y + y);
}

export function toLocal(index, { x, z, y = districts[index].y }) {
  const d = districts[index], c = Math.cos(d.yaw), s = Math.sin(d.yaw);
  return point(c * (x - d.x) - s * (z - d.z), s * (x - d.x) + c * (z - d.z), y - d.y);
}

// All corridors include their round ends. Shared endpoint objects mark
// junctions, while overlapping edges are freely walkable without a lane lock.
export const paths = [];
function connect(width, ...points) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    paths.push({ a, b, width });
  }
}

const [square, pyramid, park, theatre, toptani, hall] = districts;
const streetRails=railFrames(toptani);
const ahead = (i, metres) => toWorld(i, { x: 0, z: -metres });
const ends = districts.map((_, i) => ahead(i, 75));
const promenade = ends[5], crossing = ahead(4, 51.1);
for (const [i, d] of districts.entries()) {
  connect(18, ahead(i, -6), d);
  if (d === toptani) connect(18, d, crossing, ends[i]);
  else connect(18, d, ends[i]);
}

// Square, pedestrian frontage and the west street.
const paving = (x, z) => point(x, z, .08);
const turn = paving(-44.8, -10.34), corner = paving(-44.71, -58.08);
const westTurn = point(-235.87, -165.62);
connect(12, ends[6], point(-264.94, -179.93), westTurn);
connect(9, westTurn, paving(-227.2, -176.48), paving(-171.94, -153.38), square);
connect(16, square, theatre);
connect(13, square, corner, turn, ends[3]);
connect(13, ends[0], corner);
connect(12, turn, paving(-31.81, 47.83), paving(-10.71, 64.98), point(5.8, 80), hall);

// Shared boulevard, with the raised deck of the Lana crossing.
connect(17, promenade, park);
connect(17, ends[2], point(65.9, 387), point(68.4, 399, .18), point(74, 425, .18),
  point(76.5, 437), pyramid);
connect(7, promenade, paving(89.61, 159.51), paving(186.7, 138.64), paving(274.75, 104.16),
  paving(344.04, 78.1), paving(385.94, 64.43), crossing);

const length = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Cache graph distances once. The HUD only needs to score the two endpoints
// of each corridor the player currently occupies, even at a junction.
const nodes = [...new Set(paths.flatMap(p => [p.a, p.b]))];
const costs = nodes.map(a => nodes.map(b => a === b ? 0 : Infinity));
for (const { a, b } of paths) {
  const i = nodes.indexOf(a), j = nodes.indexOf(b);
  costs[i][j] = costs[j][i] = length(a, b);
}
// Retain the first hop of each shortest path as well as its cost. The
// map can then trace exactly the same junctions as the existing compass.
const hops = costs.map(row=>row.map((_,i)=>i));
for (const k of nodes.keys()) {
  for (const [i,row] of costs.entries()) {
    if (row[k] === Infinity) continue;
    for (const j of nodes.keys()) {
      const candidate = row[k] + costs[k][j];
      if (candidate >= row[j]) continue;
      row[j] = candidate;
      hops[i][j] = hops[i][k];
    }
  }
}

function corridor({a,b,width}) {
  return {
    a, b, dx: b.x - a.x, dz: b.z - a.z, radius: width / 2, lengthSq: length(a, b) ** 2
  };
}
const corridors=paths.map(corridor);
// A short pedestrian spur, excluded from the vehicle network, traffic
// seeds and district route graph. It rejoins the park boulevard at x=7.
const firstAidPath=corridor({width:3.6,a:toWorld(2,{x:7,z:-32.8}),b:toWorld(2,{x:18.4,z:-32.8,y:-.03})});
// The rounded end of the Kalaja lay-by goes beyond the old straight
// walking strip. Keep it open to visitors without routing traffic into it.
const sidePost=toptaniPosts[1];
const apronEnd=d=>toWorld(toptaniIndex,{
  x:sidePost.x+d*Math.sin(sidePost.yaw),z:sidePost.z+d*Math.cos(sidePost.yaw)
});
const kalajaBay=corridor({width:4.8,a:apronEnd(-2.4),b:apronEnd(2.4)});
const driveways=[...corridors,kalajaBay];
const walks=[...driveways,firstAidPath];

/** @type {ReturnType<typeof createStreets> | undefined} */
let openNetwork;
function network() {
  return openNetwork ??= createStreets(corridors, districts.map((d, i) => ({
    a: ahead(i, -6), b: ends[i], name: d.short
  })));
}

// Keep this read-only. Entering the existing open street session creates
// the network; a camera query must never build it or modify the route.
export function clearDistrictView(index,from,to,pad,travel=false) {
  if (!districts[index]) return true;
  const d=districts[index], c=Math.cos(d.yaw), s=Math.sin(d.yaw);
  const x=d.x+c*from.x+s*from.z, z=d.z-s*from.x+c*from.z;
  const endX=d.x+c*to.x+s*to.z, endZ=d.z-s*to.x+c*to.z;
  if (travel && railHit(streetRails,x,d.y-toptani.y+from.y,z,endX-x,to.y-from.y,endZ-z,pad)) return false;
  return !openNetwork || openNetwork.cameraClear(x,z,endX,endZ,pad);
}

export function openParking() {
  return network().parking;
}

export function streetLanes(index, localPosition) {
  return network().lanesAt(toWorld(index, localPosition));
}

export function openStreetAt(index, localPosition) {
  const r = network().nearest(toWorld(index, localPosition));
  return r && r.gap <= 1e-6 ? r.name : '';
}

function projection(p, { a, dx, dz, lengthSq }) {
  return Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSq));
}

// The encounter lane is just inside its wider paved corridor. Test beyond
// the kerb before a lateral exit so brushing an ordinary wall cannot make
// a crowd disappear. Both ends of the lane extend onto the path network.
export function leavesLane(index, { x, z }, open = false, freeGround = false) {
  if (z < -72 || z > 3) return true;
  if (Math.abs(x) <= 8.7) return false;
  if (open) {
    // A diagonal path may overlap the kerb at its edge and then turn.
    // Check the seam itself, then take one projected step to distinguish
    // an angled exit from a thin sliver beside an ordinary wall.
    const side = Math.sign(x), seam = { x: side * 9.02, z };
    if (freeGround) {
      const a = toWorld(index, {x:side*8.7,z});
      const b = toWorld(index, {x:side*9.35,z});
      if (network().canStep(a.x,a.z,b.x,b.z)) return true;
    }
    if (length(seam, walkCity(index, seam, seam, true)) > 1e-6) return false;
    return length(seam, walkCity(index, seam, { x: seam.x + side, z }, true)) > .2;
  }
  const probe = toWorld(index, { x:Math.sign(x) * 9.35, z });
  for (const edge of corridors) {
    const t = projection(probe, edge);
    const dx = probe.x - edge.a.x - t*edge.dx, dz = probe.z - edge.a.z - t*edge.dz;
    if (dx*dx + dz*dz <= edge.radius ** 2) return true;
  }
  return false;
}

// Require a short walk inside the lane before joining. The gap between
// entrance and exit keeps diagonal motion near an edge from toggling modes.
export function gatheringAt(index, position, skipOrigin = false) {
  const world = toWorld(index, position);
  for (let i = 0; i < districts.length; i++) {
    if (skipOrigin && i === index) continue;
    // The farthest entry corner is under 72 m from the district origin.
    const d = districts[i];
    if (Math.abs(world.x-d.x) > 72 || Math.abs(world.z-d.z) > 72) continue;
    const local = i === index ? position : toLocal(i, world);
    if (Math.abs(local.x) <= 8.1 && local.z >= -71.4 && local.z <= 2.4) return i;
  }
  return -1;
}

// Project to the nearest edge only if the step left the union of all paths.
// Moving diagonally into a kerb keeps the component along the pavement.
function constrain(p, open = false, fromX = p.x, fromZ = p.z, limitSq = Infinity, pedestrian = true) {
  let best = Infinity, x = p.x, z = p.z, y = p.y;
  for (const edge of !open ? corridors : pedestrian ? walks : driveways) {
    const { a, b, dx, dz, radius } = edge;
    const t = projection(p, edge);
    const rx = p.x - a.x - t * dx, rz = p.z - a.z - t * dz;
    const r = Math.hypot(rx, rz);
    const outside = r - radius;
    if (outside >= best) continue;
    if (outside <= 0) {
      p.y = a.y + (b.y - a.y) * t;
      return p;
    }
    const px = p.x - rx * outside / r, pz = p.z - rz * outside / r;
    if ((px-fromX)**2 + (pz-fromZ)**2 > limitSq) continue;
    best = outside;
    x = px;
    z = pz;
    y = a.y + (b.y - a.y) * t;
  }
  if (open) {
    const road = network().nearest(p, fromX, fromZ, limitSq);
    if (road && road.gap < best) {
      x = road.x;
      z = road.z;
      y = road.y;
    } else if (best === Infinity) {
      x = fromX;
      z = fromZ;
    }
  }
  p.x = x;
  p.z = z;
  p.y = y;
  return p;
}

export function walkCity(index, from, to, open = false, pedestrian = true, freeGround = false) {
  const p = toWorld(index, from);
  // Normal fixed steps use one projection. Split longer displacements so a
  // single step cannot skip pavement corners or jump between parallel roads.
  const count = Math.max(1, Math.ceil(length(from, to)));
  const end = toWorld(index, to);
  const dx = (end.x - p.x) / count, dz = (end.z - p.z) / count;
  // Two adjacent pavements can both be close to a requested step. Never
  // snap to a kerb on the far side of a gap outside the movement budget.
  const stepSq = dx*dx + dz*dz;
  const limitSq = open && stepSq > 0 ? stepSq + 1e-9 : Infinity;
  for (let i = 0; i < count; i++) {
    const x = p.x, z = p.z;
    p.x += dx;
    p.z += dz;
    if (freeGround && open && pedestrian && stepSq > 0) {
      const {canStep} = network();
      // Preserve existing decks, lanes and bridge heights. When projection
      // would tether the walker to the road, sweep the actual ground step.
      const tx=p.x, tz=p.z;
      constrain(p, true, x, z, limitSq, true);
      const paved = Math.abs(tx-p.x)+Math.abs(tz-p.z) < 1e-7;
      if (!paved || (p.y < .17 && !canStep(x,z,tx,tz))) {
        if (canStep(x,z,tx,tz)) {
          p.x=tx;
          p.z=tz;
          p.y=.08;
        } else if (!paved || canStep(x,z,x,z)) {
          // Slide along walls, never through corners.
          p.x=dx && canStep(x,z,tx,z) ? tx : x;
          p.z=dz && canStep(p.x,z,p.x,tz) ? tz : z;
        }
      }
    } else constrain(p, open, x, z, limitSq, pedestrian);
    if (open) slideRails(p,x,z,streetRails,pedestrian ? .34 : .78);
  }
  return toLocal(index, p);
}

/** @typedef {{x:number,z:number}} MapPoint */
function appendPoint(line, point) {
  const last = line.at(-1);
  if (!last || length(last,point) > 1e-6) line.push({x:point.x,z:point.z});
}

/** @param {MapPoint[]} [trace] */
export function directionsTo(index, from, targetIndex, open = false, trace) {
  const world = toWorld(index, from);
  if (trace) appendPoint(trace,world);
  const p = constrain({...world}), target = districts[targetIndex];
  // A marked walk off the seven original paths first rejoins the nearest
  // connected crossing. Heading stays in the player's current district.
  const gap = open ? length(p, world) : 0;
  if (gap > 1e-6) {
    // At a parallel footway the graph junction may be a block away.
    // Prefer the nearby kerb only where all intervening surfaces meet.
    const spur=firstAidPath, t=projection(world,spur);
    const onSpur=(world.x-spur.a.x-t*spur.dx)**2+(world.z-spur.a.z-t*spur.dz)**2<=spur.radius**2+1e-6;
    // From an open verge a perpendicular return avoids routing a walker
    // along the outside of parked vehicles to a distant intersection.
    const footLink = gap < 16 && network().canStep(world.x,world.z,p.x,p.z);
    const link = onSpur || footLink || gap < 9 && network().crosses(world, p)
      ? { next: p, exit: p, distance: gap }
      : network().route(world);
    if (link) {
      if (trace) {
        for (let at=link.next; at; at=at.via) appendPoint(trace,at);
      }
      const tail = directionsTo(index,toLocal(index,link.exit),targetIndex,false,trace);
      const waypoint = toLocal(index,link.next);
      return {...waypoint,distance:link.distance+tail.distance,
        yaw:Math.atan2(waypoint.x-from.x,from.z-waypoint.z)};
    }
  }
  const remaining = costs[nodes.indexOf(target)];
  let next = target, distance = Infinity, stride = 0;
  for (const edge of corridors) {
    const { a, b, dx, dz, radius } = edge;
    const t = projection(p, edge);
    if ((p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2 > radius ** 2 + 1e-6) continue;
    for (const node of [a, b]) {
      const leg = length(p, node);
      const total = leg + remaining[nodes.indexOf(node)];
      if (total > distance + 1e-6 || (Math.abs(total - distance) < 1e-6 && leg <= stride)) continue;
      next = node;
      distance = total;
      stride = leg;
    }
  }
  if (trace && Number.isFinite(distance)) {
    const goal=nodes.indexOf(target);
    let at=nodes.indexOf(next);
    appendPoint(trace,next);
    while (at!==goal) {
      at=hops[at][goal];
      appendPoint(trace,nodes[at]);
    }
  }
  const waypoint = toLocal(index, next);
  return { ...waypoint, distance, yaw: stride < 1e-6 ? 0 : Math.atan2(waypoint.x - from.x, from.z - waypoint.z) };
}

// North is -Z. Positive signed turns follow the clockwise camera bearing.
// Ignore sub-metre joins and gentle changes in the street centreline.
export function firstBend(points) {
  let run=0, previous;
  for (let i=1; i<points.length; i++) {
    const a=points[i-1], b=points[i], meters=length(a,b);
    if (meters>=.6) {
      const yaw=Math.atan2(b.x-a.x,a.z-b.z);
      if (previous!=null) {
        const delta=Math.atan2(Math.sin(yaw-previous),Math.cos(yaw-previous));
        if (Math.abs(delta)>=Math.PI/6) {
          const direction=Math.abs(delta)>Math.PI*.84?'Kthehu':delta>0?'Djathtas':'Majtas';
          return {direction, meters:Math.ceil(run)};
        }
      }
      previous=yaw;
    }
    run+=meters;
  }
  return null;
}

export function routePreview(index,from,target,open=true) {
  const points=/** @type {MapPoint[]} */ ([]);
  const guide=directionsTo(index,from,target,open,points);
  return {points,guide,bend:firstBend(points)};
}

// Sample the same route for the on-foot and kart guides at the existing
// navigation cadence. Retain only the part that the player can see ahead.
export function refreshGuide(t,player) {
  const way=t.waypoints;
  way.length=0;
  t.bend=null;
  if (t.destination<0) return;
  const open=!!t.ride;
  const {points,guide,bend}=routePreview(t.district,player,t.destination,open);
  t.next=guide;
  t.bend=bend;
  let span=0;
  for (let i=1;i<points.length && span<44;i++) {
    const local=toLocal(t.district,points[i]);
    const {y}=walkCity(t.district,local,local,open);
    way.push({x:local.x,y,z:local.z});
    span+=length(points[i-1],points[i]);
  }
}
