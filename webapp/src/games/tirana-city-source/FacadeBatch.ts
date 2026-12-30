import { BoxGeometry, BufferAttribute, BufferGeometry, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Reuse Three's face order, winding and UV islands. These CPU templates are
// never uploaded. Only the final, per-building material batches reach WebGL.
function template(source: BoxGeometry | PlaneGeometry) {
  const geometry = source.toNonIndexed();
  const { position, normal, uv } = geometry.attributes;
  const result = { position: position.array, normal: normal.array, uv: uv.array, count: position.count };
  geometry.dispose();
  source.dispose();
  return result;
}
const solid = template(new BoxGeometry());
const facing = template(new PlaneGeometry());

type Panel = {
  shape: typeof solid;
  x: number; y: number; z: number;
  w: number; h: number; d: number;
  yaw: number;
};

// Fill the destination directly instead of creating a geometry, rotating,
// translating, expanding its indices and then copying it for every window.
function panels(items: Panel[]) {
  let count = 0;
  for (const item of items) count += item.shape.count;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  let cursor = 0;
  for (const { shape, x, y, z, w, h, d, yaw } of items) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // Three normalizes the rotated face normals again during translation.
    // All faces are axis-aligned before yaw, so one unit vector suffices.
    const nx = Math.fround(c), nz = Math.fround(s);
    const inverseLength = 1 / Math.sqrt(nx * nx + nz * nz);
    const nc = nx * inverseLength, ns = nz * inverseLength;
    const p = shape.position, n = shape.normal;
    uv.set(shape.uv, cursor / 3 * 2);
    for (let i = 0; i < p.length; i += 3) {
      // Match the Float32 rounding of the original geometry and its separate
      // rotateY / translate passes, even at large world coordinates.
      const px = Math.fround(p[i] * w), pz = Math.fround(p[i + 2] * d);
      position[cursor] = Math.fround(c * px + s * pz) + x;
      position[cursor + 1] = Math.fround(p[i + 1] * h) + y;
      position[cursor + 2] = Math.fround(-s * px + c * pz) + z;
      normal[cursor] = nc * n[i] + ns * n[i + 2];
      normal[cursor + 1] = n[i + 1];
      normal[cursor + 2] = -ns * n[i] + nc * n[i + 2];
      cursor += 3;
    }
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(position, 3))
    .setAttribute('normal', new BufferAttribute(normal, 3))
    .setAttribute('uv', new BufferAttribute(uv, 2));
}

/** One color on one landmark. Preserve insertion order for transparent glazing
 * and keep authored shapes, extrusions and arbitrary beam rotations intact. */
export class FacadeBatch {
  private pending: Panel[] = [];
  private parts: BufferGeometry[] = [];

  panel(x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) {
    this.pending.push({ shape: d === 0 ? facing : solid, x, y, z, w, h, d, yaw });
  }

  private flush() {
    if (!this.pending.length) return;
    this.parts.push(panels(this.pending));
    this.pending.length = 0;
  }

  add(geometry: BufferGeometry) {
    this.flush();
    if (geometry.index) {
      this.parts.push(geometry.toNonIndexed());
      geometry.dispose();
    } else this.parts.push(geometry);
  }

  finish() {
    this.flush();
    if (this.parts.length === 1) return this.parts.pop()!;
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    return merged;
  }
}
