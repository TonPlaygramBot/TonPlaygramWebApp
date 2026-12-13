import type { BufferGeometry } from 'three';
import { groundHeight } from '../tirana-east/terrainCore.mjs';

type PavingSource = { raisedPavingAt(x: number, z: number): BufferGeometry | undefined };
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
function topAt(geometry: BufferGeometry, x: number, z: number) {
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

/** One presentation offset for the local rig and camera. Input y is the
 * simulation floor before CityRelief, which moves both player and road. */
export class WalkingPavement {
  private x = Infinity;
  private z = Infinity;
  private level = 0;
  lift = 0;
  constructor(private readonly source: PavingSource) {}

  reset() {
    this.x = Infinity;
    return this.lift = 0;
  }

  update(x: number, y: number, z: number, dt: number) {
    const level = y - groundHeight(x, z);
    // Ground poses span .08–.11 m. Bridges, upper floors and airborne
    // poses have their own heights, even when their plan overlaps a walk.
    if (level < .075 || level > .12) return this.reset();
    const geometry = this.source.raisedPavingAt(x, z);
    const target = geometry ? Math.max(0, Math.min(.16, topAt(geometry, x, z) - y)) : 0;
    if ((this.x - x) ** 2 + (this.z - z) ** 2 > 16) this.lift = target;
    else {
      // Ease streamed-in steps and step-downs. Rebase on a change between
      // road and path floors so the same pavement keeps its actual height.
      const previous = this.lift > 0 ? Math.max(0, this.lift + this.level - level) : 0;
      this.lift = target + (previous - target) * Math.exp(-28 * Math.max(0, dt));
      if (this.lift < .0001) this.lift = 0;
    }
    this.x = x;
    this.z = z;
    this.level = level;
    return this.lift;
  }
}
