import * as T from 'three';
import { institutionLetters } from './RaisedInstitutionName';
import { facadeEdges, type FacadeEdge } from './sourceCore.mjs';

// Only the reviewed arc of OSM way 236566880. The shell is a visual
// inset. Plinth and roof still follow the exterior and WORLD is immutable.
export function bankFront(points: number[][], height: number) {
  if (!Number.isFinite(height) || Math.abs(height - 12.8) > 0.05 || points.length < 15) return;
  const edges = facadeEdges(points);
  const arc = edges.slice(4, 13);
  const close = (p: number[], x: number, z: number) => Math.hypot(p[0] - x, p[1] - z) < 0.05;
  if (
    edges.length !== points.length ||
    !close(arc[0].a, -158.17, -51) ||
    !close(arc[8].b, -142.57, -35.09) ||
    !close(arc[4].a, -149.03, -46.46) ||
    !arc.every((e) => e.nx > 0.15 && e.nz < -0.15 && e.length < 4)
  )
    return;
  const rim = [...arc.map((e) => e.a), arc[8].b];
  const inset = rim.map(([x, z], i) => {
    const before = arc[Math.max(0, i - 1)],
      after = arc[Math.min(i, 8)];
    const nx = before.nx + after.nx,
      nz = before.nz + after.nz;
    const d = 1.86 / Math.hypot(nx, nz);
    return [x - nx * d, z - nz * d];
  });
  const shell = [...points.slice(0, 5), ...inset, ...points.slice(13)];
  return { shell, arc, rim, inset, height };
}

type Add = (color: number, geometry: T.BufferGeometry) => void;
type Wall = (
  e: FacadeEdge,
  c: number,
  u: number,
  y: number,
  w: number,
  h: number,
  d: number,
  o?: number
) => void;
const iron = 0x292e32,
  pane = 0x28434a;
export const BANK_GILT = 0xdeb875;
export function bankEntrance(
  front: NonNullable<ReturnType<typeof bankFront>>,
  trim: number,
  brick: number,
  add: Add,
  wall: Wall
) {
  const { rim, inset, arc, height } = front;
  const path = new T.Shape([...rim, ...inset.slice().reverse()].map(([x, z]) => new T.Vector2(x, -z)));
  const band = (color: number, y: number, h: number) =>
    add(
      color,
      new T.ExtrudeGeometry(path, { bevelEnabled: false, depth: h }).rotateX(-Math.PI / 2).translate(0, y, 0)
    );
  const sill = 0.87,
    soffit = height - 1.67;
  band(trim, 0, sill);
  band(trim, soffit, 0.11);
  band(brick, soffit + 0.11, height - soffit - 0.11);
  const length = arc.reduce((s, e) => s + e.length, 0);
  const locate = (u: number) => {
    let d = u;
    for (const e of arc) {
      if (d <= e.length) return { e, d };
      d -= e.length;
    }
    return { e: arc[8], d: arc[8].length };
  };
  // Broad stone piers divide three large openings. Brick returns
  // separate the narrower, shorter recesses on either side.
  for (const side of [-1, 1]) {
    for (const span of [2.26, 6.78, 8.22]) {
      const { e, d } = locate(length / 2 + side * span);
      wall(
        e,
        span > 8 ? brick : trim,
        d,
        (sill + soffit) / 2,
        span > 8 ? 1.96 : 0.9,
        soffit - sill,
        2.04,
        -0.87
      );
    }
    const { e, d } = locate(length / 2 + side * 10.43);
    wall(e, brick, d, soffit - 0.5, 2.83, 1.01, 2.0, -0.963);
    wall(e, trim, d, soffit - 1.06, 2.85, 0.13, 2.0, -0.96);
  }
  // A recessed, closed entrance inside the footprint. No new interaction.
  const centre = locate(length / 2);
  const door = (c: number, x: number, y: number, w: number, h: number, z: number) =>
    wall(centre.e, c, centre.d + x, y, w, h, 0.11, z);
  door(iron, 0, 3.05, 3.13, 4.4, -1.55);
  door(pane, 0, 3, 2.74, 4.09, -1.48);
  for (let i = -5; i <= 5; i++) door(iron, i * 0.246, 3, i === 0 ? 0.095 : 0.044, 4.1, -1.385);
  for (const y of [2.19, 3.57, 4.86]) door(iron, 0, y, 2.72, 0.067, -1.38);
  // Short front rail, subdivided along the mapped curve. Use shallow
  // strips for the bars so the entire grille shares a single material.
  let start = 0;
  for (const e of arc) {
    const a = Math.max(0, length / 2 - 6.78 - start),
      b = Math.min(e.length, length / 2 + 6.78 - start);
    if (b > a) {
      for (const y of [1.06, 1.52, 2.68, 2.81]) wall(e, iron, (a + b) / 2, y, b - a, 0.064, 0.07, -0.08);
      for (let u = a + 0.09; u < b; u += 0.18)
        add(
          iron,
          new T.PlaneGeometry(0.043, 1.96)
            .rotateY(e.yaw)
            .translate(e.a[0] + u * e.ux - e.nx * 0.05, 1.85, e.a[1] + u * e.uz - e.nz * 0.05)
        );
    }
    wall(e, trim, e.length / 2, height - 0.123, e.length + 0.04, 0.207, 0.26, 0.024);
    start += e.length;
  }
  // Follow the fascia, with local +X going toward the viewer's right.
  const text = institutionLetters('BANKA E SHQIPËRISË', 0.042);
  const size = text.boundingBox!.getSize(new T.Vector3());
  const pos = text.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const { e, d } = locate(length / 2 - (pos.getX(i) * 10) / size.x);
    const offset = pos.getZ(i) + 0.046;
    pos.setXYZ(
      i,
      e.a[0] + e.ux * d + offset * e.nx,
      height - 0.9 + (pos.getY(i) * 0.61) / size.y,
      e.a[1] + e.uz * d + offset * e.nz
    );
  }
  text.computeVertexNormals();
  add(BANK_GILT, text);
}

// Panoramax b2aab7ea-3dd2-4bf8-87e6-d7e6c2546aaa, 13 February 2026.
// Lower grilles, a separate short row and narrow paired upper sashes.
// Keep the original game spacing along the mapped north street wall.
export function bankStreetWindows(e: FacadeEdge, trim: number, add: Add, wall: Wall) {
  const count = Math.max(1, Math.round(e.length / 3.8)),
    pitch = e.length / count;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) * pitch;
    const face = (color: number, dx: number, y: number, w: number, h: number, offset: number) =>
      add(
        color,
        new T.PlaneGeometry(w, h)
          .rotateY(e.yaw)
          .translate(e.a[0] + e.ux * (u + dx) + e.nx * offset, y, e.a[1] + e.uz * (u + dx) + e.nz * offset)
      );
    face(iron, 0, 8.97, 1.61, 2.82, 0.046);
    face(trim, 0, 8.82, 1.44, 2.45, 0.057);
    for (const dx of [-0.326, 0.326]) face(pane, dx, 8.82, 0.574, 2.26, 0.073);
    wall(e, trim, u, 7.55, 1.65, 0.118, 0.29, 0.14);
    for (const [y, h] of [
      [2.88, 2.15],
      [5.31, 1.12]
    ]) {
      face(iron, 0, y, 1.61, h + 0.18, 0.038);
      face(pane, 0, y, 1.45, h, 0.063);
      for (let j = -3; j <= 3; j++) face(iron, j * 0.215, y, 0.039, h, 0.147);
      for (const t of [-0.38, 0, 0.38]) face(iron, 0, y + h * t, 1.5, 0.05, 0.159);
      wall(e, iron, u, y - h / 2 - 0.072, 1.61, 0.085, 0.22, 0.102);
    }
  }
}
