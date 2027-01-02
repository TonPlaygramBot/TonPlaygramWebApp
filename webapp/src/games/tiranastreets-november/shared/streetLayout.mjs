import {cellKey} from './spatialKeys.mjs';
import {footprintBounds} from './footprintBounds.mjs';
import { WORLD } from './world.mjs';
import { spatialIndex } from '../../tirana-city-completion/placementCore.mjs';
import { CITY_COMPLETION } from '../../tirana-city-completion/data.mjs';
import { OSM_SIGNAL_NODES } from './verifiedStreetFixtureData.mjs';
import { resolveVerifiedSignals } from './verifiedSignalCore.mjs';

// Shared, deterministic city fixtures. The server and the renderer use the same
// doorway, stop lines and signal clock; none of these depend on camera axes.
export const SIDEWALK_WIDTH = 2.4;
export const SIDEWALK_HEIGHT = 0.23;
export const CITIZEN_COUNT = 72;
export const segmentDistance = (x, z, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))
  );
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
// Keep exact clearance tests after discarding blocks outside the query.
const footprintsAt = spatialIndex(
  WORLD.buildings.map(footprintBounds), b => [b.minX, b.minZ, b.maxX, b.maxZ], 80
);
function shopSite() {
  for (let radius = 22; radius <= 100; radius += 9) {
    for (let i = 0; i < 24; i++) {
      const x = -59.39 + Math.cos((i * Math.PI) / 12) * radius;
      const z = 126.25 + Math.sin((i * Math.PI) / 12) * radius;
      if (
        footprintsAt(x,z,6).some(
          (b) =>
            x + 6 > b.minX && x - 6 < b.maxX && z + 6 > b.minZ && z - 5 < b.maxZ
        )
      )
        continue;
      if (
        WORLD.roads.some(
          (r) => !r.walk && segmentDistance(x, z, r.a, r.b) < r.w / 2 + 7.8
        )
      )
        continue;
      return { x, z, name: 'Arben · Arsenal' };
    }
  }
  return { x: -42, z: 82, name: 'Arben · Arsenal' };
}
export const SHOP = shopSite();
// Boxes are local to the shop. The 2.5 m doorway opens toward local +Z.
export const SHOP_SOLIDS = [
  [-5, -4.2, -4.72, 4.2],
  [4.72, -4.2, 5, 4.2],
  [-5, -4.2, 5, -3.92],
  [-5, 3.92, -1.25, 4.2],
  [1.25, 3.92, 5, 4.2],
  [-3.8, -2.65, 3.1, -1.8],
  [-4.55, -0.9, -3.8, 2.6],
  [3.8, -0.9, 4.55, 2.6]
];
export function insideShop(p, shop = SHOP) {
  return (
    Math.abs(p.x - shop.x) < 4.7 && p.z - shop.z > -3.8 && p.z - shop.z < 3.9
  );
}
export function canReachCounter(p, shop = SHOP) {
  return (
    !p.carId &&
    Math.abs(p.x - shop.x) < 3.5 &&
    p.z - shop.z > -1.7 &&
    p.z - shop.z < 1.4
  );
}
export function collideShop(p, radius) {
  if (Math.abs(p.x - SHOP.x) > 7 || Math.abs(p.z - SHOP.z) > 7) return false;
  let hit = false;
  for (const [a, b, c, d] of SHOP_SOLIDS) {
    const x = p.x - SHOP.x,
      z = p.z - SHOP.z;
    const qx = Math.max(a, Math.min(c, x)),
      qz = Math.max(b, Math.min(d, z));
    const dx = x - qx,
      dz = z - qz,
      distance = Math.hypot(dx, dz);
    if (distance >= radius) continue;
    hit = true;
    if (distance > 0.0001) {
      p.x = SHOP.x + qx + (dx / distance) * (radius + 0.005);
      p.z = SHOP.z + qz + (dz / distance) * (radius + 0.005);
    } else {
      const edges = [
        [x - a, a - radius, z],
        [c - x, c + radius, z],
        [z - b, x, b - radius],
        [d - z, x, d + radius]
      ].sort((u, v) => u[0] - v[0]);
      p.x = SHOP.x + edges[0][1];
      p.z = SHOP.z + edges[0][2];
    }
  }
  return hit;
}

const roadCells = new Map();
for (const r of WORLD.roads) {
  if (r.walk) continue;
  const pad = r.w / 2 + SIDEWALK_WIDTH + 1;
  const x0 = Math.floor((Math.min(r.a[0], r.b[0]) - pad) / 32);
  const x1 = Math.floor((Math.max(r.a[0], r.b[0]) + pad) / 32);
  const z0 = Math.floor((Math.min(r.a[1], r.b[1]) - pad) / 32);
  const z1 = Math.floor((Math.max(r.a[1], r.b[1]) + pad) / 32);
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const key = cellKey(x, z);
      const roads = roadCells.get(key);
      if (roads) roads.push(r);
      else roadCells.set(key, [r]);
    }
  }
}
export const roadsNear = (x, z) =>
  roadCells.get(cellKey(Math.floor(x / 32), Math.floor(z / 32))) || [];
export function onCarriageway(x, z, margin = 0) {
  return roadsNear(x, z).some(
    (r) => segmentDistance(x, z, r.a, r.b) < r.w / 2 + margin
  );
}
export function pavementHeight(x, z) {
  if (insideShop({ x, z })) return SIDEWALK_HEIGHT;
  const roads = roadsNear(x, z);
  if (roads.some((r) => segmentDistance(x, z, r.a, r.b) < r.w / 2 + 0.08))
    return 0.1;
  if (
    !roads.some(
      (r) => segmentDistance(x, z, r.a, r.b) < r.w / 2 + SIDEWALK_WIDTH
    )
  )
    return 0.08;
  let height = SIDEWALK_HEIGHT;
  for (const s of signalsNear(x, z)) {
    if (s.crossing === false) continue;
    const ramp = Math.max(
      0,
      Math.min(1, (Math.hypot(x - s.x, z - s.z) - s.width / 2 - 2) / 0.9)
    );
    height = Math.min(height, 0.115 + 0.115 * ramp);
  }
  return height;
}

export const poleClear = (x,z) => !onCarriageway(x,z,.28)
  && Math.abs(x-SHOP.x)+Math.abs(z-SHOP.z)>13
  && !footprintsAt(x,z,.2).some(b=>x>=b.minX-.2 && x<=b.maxX+.2 && z>=b.minZ-.2 && z<=b.maxZ+.2);
export const VERIFIED_SIGNALS = resolveVerifiedSignals(OSM_SIGNAL_NODES,CITY_COMPLETION.fixtures,roadsNear,poleClear);
// Retain only candidate intersections while placing lights. Even a short
// segment establishes the original position and tie order of a junction.
function signalJunctions() {
  const junctions = new Map();
  for (const road of WORLD.roads) {
    if (road.walk || road.w < 5.8 || road.bridge) continue;
    const len = Math.hypot(road.b[0] - road.a[0], road.b[1] - road.a[1]);
    for (let end = 0; end < 2; end++) {
      const a = end ? road.b : road.a, b = end ? road.a : road.b;
      const key = cellKey(Math.round(a[0]), Math.round(a[1]));
      let j = junctions.get(key);
      if (!j) {
        j = { x: a[0], z: a[1], arms: [] };
        junctions.set(key, j);
      }
      if (len < 13) continue;
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      if (
        !j.arms.some(
          (v) =>
            Math.abs(Math.atan2(Math.sin(v.yaw - yaw), Math.cos(v.yaw - yaw))) <
            0.35
        )
      )
        j.arms.push({ road, yaw, len });
    }
  }
  const candidates = [];
  for (const j of junctions.values()) {
    if (j.arms.length < 3) continue;
    j.distance = Math.hypot(j.x + 59, j.z - 126);
    candidates.push(j);
  }
  return candidates.sort((a, b) => a.distance - b.distance);
}
export const SIGNALS = [];
for (const j of signalJunctions()) {
  if (VERIFIED_SIGNALS.some(s=>Math.hypot(s.x-j.x,s.z-j.z)<34)) continue;
  if (SIGNALS.some((s) => Math.hypot(s.x - j.x, s.z - j.z) < 35)) continue;
  const junction = SIGNALS.length;
  for (const arm of j.arms) {
    const ux = Math.sin(arm.yaw),
      uz = Math.cos(arm.yaw),
      setback = Math.min(11, arm.len * 0.38);
    const poleX = j.x + ux * setback + uz * (arm.road.w / 2 + 0.48);
    const poleZ = j.z + uz * setback - ux * (arm.road.w / 2 + 0.48);
    // Only simulate stop lines whose physical signal fits on the sidewalk.
    // This prevents vehicles obeying a light that the renderer cannot place.
    if (
      onCarriageway(poleX, poleZ, 0.35) ||
      Math.abs(poleX - SHOP.x) + Math.abs(poleZ - SHOP.z) <= 13 ||
      footprintsAt(poleX,poleZ).some(
        (b) =>
          poleX >= b.minX &&
          poleX <= b.maxX &&
          poleZ >= b.minZ &&
          poleZ <= b.maxZ
      )
    )
      continue;
    SIGNALS.push({
      id: `signal-${junction}-${SIGNALS.length}`,
      junction,
      x: j.x + ux * setback,
      z: j.z + uz * setback,
      yaw: arm.yaw,
      width: arm.road.w,
      name: arm.road.name,
      axis: Math.abs(ux) > Math.abs(uz) ? 0 : 1
    });
  }
  if (SIGNALS.length >= 64) break;
}
SIGNALS.push(...VERIFIED_SIGNALS);
const junctionLights=new Map(SIGNALS.map(s=>[s.id,s]));
export const phaseForSoloSignal=(id,seconds)=>{
  const signal=junctionLights.get(id);
  return signal?signalPhase(signal,seconds):null;
};
export const SOLO_SIGNAL_FIXTURES=SIGNALS.map(s=>({
  id:s.id,kind:'traffic_signals',road:s.name,point:[s.x,s.z],yaw:s.yaw,
  x:s.poleX??s.x+Math.cos(s.yaw)*(s.width/2+.48),
  z:s.poleZ??s.z-Math.sin(s.yaw)*(s.width/2+.48),
  placement:s.source?'OSM tagged control; inferred roadside mount':'Legacy simulated control',
  y:.1,
}));
const signalCells = new Map();
for (const signal of SIGNALS) {
  const pad = signal.width / 2 + 12;
  for (
    let x = Math.floor((signal.x - pad) / 32);
    x <= Math.floor((signal.x + pad) / 32);
    x++
  )
    for (
      let z = Math.floor((signal.z - pad) / 32);
      z <= Math.floor((signal.z + pad) / 32);
      z++
    ) {
      const key = cellKey(x,z);
      if (!signalCells.has(key)) signalCells.set(key, []);
      signalCells.get(key).push(signal);
    }
}
const noSignals = Object.freeze([]);
export const signalsNear = (x, z) =>
  signalCells.get(cellKey(Math.floor(x / 32), Math.floor(z / 32))) || noSignals;
const signalCycleSecond=(signal,seconds)=>(((seconds+signal.junction*1.7)%32)+32)%32;
export function signalPhase(signal, seconds) {
  const t = signalCycleSecond(signal,seconds);
  if (t >= 24) return 'red'; // all traffic stops for the pedestrian interval
  const local = signal.axis === 0 ? t : t - 12;
  return local >= 0 && local < 9
    ? 'green'
    : local >= 9 && local < 11
      ? 'amber'
      : 'red';
}
/** Remaining seconds in this approach's existing amber window; timings unchanged. */
export function amberSecondsRemaining(signal,seconds) {
  const local=signalCycleSecond(signal,seconds)-(signal.axis===0?0:12);
  return local>=9&&local<11?11-local:0;
}
export function pedestrianGreen(signal, seconds) {
  return signalCycleSecond(signal,seconds) >= 25;
}
export function stopForSignal(vehicle, seconds) {
  const fx = -Math.sin(vehicle.heading),
    fz = -Math.cos(vehicle.heading);
  return signalsNear(vehicle.x, vehicle.z).some((s) => {
    if (signalPhase(s, seconds) === 'green') return false;
    const ux = Math.sin(s.yaw),
      uz = Math.cos(s.yaw);
    if (fx * ux + fz * uz > -0.72) return false;
    const dx = vehicle.x - s.x,
      dz = vehicle.z - s.z;
    const ahead = dx * ux + dz * uz,
      lateral = Math.abs(dx * uz - dz * ux);
    return ahead > 0 && ahead < 7 && lateral < s.width / 2 + 0.3;
  });
}

// Fraction to the first physical shop wall or display intersected by a ray.
export function shopRayDistance(a, b) {
  let result = 1;
  if (
    Math.max(a.x, b.x) < SHOP.x - 5 ||
    Math.min(a.x, b.x) > SHOP.x + 5 ||
    Math.max(a.z, b.z) < SHOP.z - 4.2 ||
    Math.min(a.z, b.z) > SHOP.z + 4.2
  )
    return result;
  for (const [x1, z1, x2, z2] of SHOP_SOLIDS) {
    let near = 0,
      far = 1;
    for (const [start, delta, min, max] of [
      [a.x, b.x - a.x, SHOP.x + x1, SHOP.x + x2],
      [a.z, b.z - a.z, SHOP.z + z1, SHOP.z + z2]
    ]) {
      if (Math.abs(delta) < 1e-8) {
        if (start < min || start > max) {
          near = 2;
          break;
        }
        continue;
      }
      const t1 = (min - start) / delta,
        t2 = (max - start) / delta;
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
    }
    if (near <= far && far > 0 && near > 0) result = Math.min(result, near);
  }
  return result;
}
