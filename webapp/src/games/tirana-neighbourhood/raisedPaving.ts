import type { BufferGeometry } from 'three';

export type PavingSource = { raisedPavingAt(x: number, z: number): BufferGeometry | undefined };
type Bins = Map<number, number[]>;
const bin = (n: number) => Math.floor(n / 8);

// The batch is a non-indexed, clipped triangle list in street coordinates.
// Keep only references to top triangles on attached walks (shader profile 1).
// The kerb front, explicit paths, steps and cut-outs cannot raise the player.
function indexWalks(geometry: BufferGeometry): Bins {
  const bins: Bins = new Map();
  const p = geometry.getAttribute('position'), style = geometry.getAttribute('corridorMaterial');
  if (!p || !style) return bins;
  for (let i = 0; i + 2 < p.count; i += 3) {
    const code = style.getX(i);
    if (code < 32 || code >= 64) continue;
    const ax = p.getX(i), bx = p.getX(i + 1), cx = p.getX(i + 2);
    const az = p.getZ(i), bz = p.getZ(i + 1), cz = p.getZ(i + 2);
    const lastX = bin(Math.max(ax, bx, cx)), lastZ = bin(Math.max(az, bz, cz));
    for (let x = bin(Math.min(ax, bx, cx)); x <= lastX; x++) {
      for (let z = bin(Math.min(az, bz, cz)); z <= lastZ; z++) {
        const key = x * 65536 + z, list = bins.get(key);
        if (list) list.push(i);
        else bins.set(key, [i]);
      }
    }
  }
  return bins;
}

// Sample the same triangle the renderer displays, including the slope to
// a crossing. Cell replacement automatically retires its index.
const indices = new WeakMap<BufferGeometry, Bins>();
export function topAt(geometry: BufferGeometry, x: number, z: number) {
  let bins = indices.get(geometry);
  if (!bins) indices.set(geometry, bins = indexWalks(geometry));
  const list = bins.get(bin(x) * 65536 + bin(z));
  if (!list) return -Infinity;
  const p = geometry.getAttribute('position');
  let top = -Infinity;
  for (const i of list) {
    const ax = p.getX(i), az = p.getZ(i);
    const ux = p.getX(i + 1) - ax, uz = p.getZ(i + 1) - az;
    const vx = p.getX(i + 2) - ax, vz = p.getZ(i + 2) - az;
    const area = ux * vz - uz * vx;
    if (Math.abs(area) < 1e-9) continue;
    const u = ((x - ax) * vz - (z - az) * vx) / area;
    const v = ((z - az) * ux - (x - ax) * uz) / area;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001) {
      top = Math.max(top, p.getY(i) * (1 - u - v) + p.getY(i + 1) * u + p.getY(i + 2) * v);
    }
  }
  return top;
}

// Fixtures are sampled only at the existing, throttled instance refresh.
// A clipped corner, an unloaded tile or a different storey must not make
// the sampled height leak onto unrelated models. topAt already includes
// the draped terrain. CityRelief will add the presentation slope once.
export function fixtureContact(source: PavingSource | undefined, x: number, z: number, expected: number) {
  const batch = source?.raisedPavingAt(x, z);
  if (!batch) return;
  const y = topAt(batch, x, z);
  if (Math.abs(y - expected) <= .23) return y;
}

export function fixtureBase(source: PavingSource | undefined, x: number, z: number, fallback: number) {
  return fixtureContact(source, x, z, fallback) ?? fallback;
}
