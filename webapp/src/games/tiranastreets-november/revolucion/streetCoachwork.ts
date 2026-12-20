import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type StreetVehicleKind = 'van' | 'lancia' | 'ambulance';
type Point = [number, number, number];
const { sin, cos, PI } = Math;
const half = PI / 2;
const directions = [-1, 1];
const tire = 0x15181b, rubber = 0x191d21, black = 0x0a0e13, dark = 0x293036;
const silver = 0xc2c9d1, steel = 0x747c84, white = 0xeef5fa, red = 0x9c1020;

// Reuse the two corner layouts for all fittings. Retain only CPU data,
// avoiding per-handle, per-lamp and per-digit mesh and UV generation.
function boxLayout(subdivisions: 1 | 3) {
  const g = new T.BoxGeometry(1, 1, 1, subdivisions, subdivisions, subdivisions);
  const p = g.attributes.position.array;
  const normal = g.attributes.normal.array;
  if (subdivisions === 3) {
    const v = new T.Vector3();
    // Inner ring vertices lie one sixth of the way out from the centre.
    const outer = (value: number) => Math.abs(value) > .25 ? Math.sign(value) : 0;
    for (let i = 0; i < p.length; i += 3) {
      v.set(outer(p[i]), outer(p[i + 1]), outer(p[i + 2])).normalize().toArray(normal, i);
    }
  }
  const indices = g.index!.array;
  g.dispose();
  return { p, normal, indices };
}
let square: ReturnType<typeof boxLayout> | undefined, rounded: typeof square;

// Static surfaces are packed once for each vehicle style. Corner normals on
// the curved parts survive batching. No textures, DOM or model downloads.
export class Batch {
  private indices: number[] = [];
  private positions: number[] = [];
  private normals: number[] = [];
  private colours: number[] = [];
  private paint = new T.Color();

  part(colour: number, g: T.BufferGeometry, x: number, y: number, z: number) {
    const { position: p, normal: n } = g.attributes;
    const rgb = this.paint.setHex(colour);
    const base = this.positions.length / 3;
    for (let j = 0; j < (g.index?.count ?? p.count); j++) {
      this.indices.push(base + (g.index ? g.index.getX(j) : j));
    }
    for (let i = 0; i < p.count; i++) {
      this.positions.push(x + p.getX(i), y + p.getY(i), z + p.getZ(i));
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      this.colours.push(rgb.r, rgb.g, rgb.b);
    }
    g.dispose();
  }

  quad(colour: number, a: Point, b: Point, c: Point, d: Point) {
    const normal = T.Triangle.getNormal(new T.Vector3(...a), new T.Vector3(...b), new T.Vector3(...c), new T.Vector3());
    const rgb = this.paint.setHex(colour);
    const base = this.positions.length / 3;
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    for (const v of [a, b, c, d]) {
      this.positions.push(...v);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colours.push(rgb.r, rgb.g, rgb.b);
    }
  }

  box(colour: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
    const { p, normal, indices } = r ? (rounded ??= boxLayout(3)) : (square ??= boxLayout(1));
    const base = this.positions.length / 3;
    const rgb = this.paint.setHex(colour);
    r = Math.min(w / 2, h / 2, d / 2, r);
    for (const i of indices) this.indices.push(base + i);
    for (let i = 0; i < p.length; i += 3) {
      this.positions.push(
        x + Math.sign(p[i]) * (w / 2 - r) + normal[i] * r,
        y + Math.sign(p[i + 1]) * (h / 2 - r) + normal[i + 1] * r,
        z + Math.sign(p[i + 2]) * (d / 2 - r) + normal[i + 2] * r
      );
      this.normals.push(normal[i], normal[i + 1], normal[i + 2]);
      this.colours.push(rgb.r, rgb.g, rgb.b);
    }
  }

  rod(colour: number, a: Point, b: Point, r: number, n = 6) {
    const start = new T.Vector3(...a), v = new T.Vector3(...b).sub(start);
    const g = new T.CylinderGeometry(r, r, v.length(), n, 1, true);
    start.addScaledVector(v, .5);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()));
    this.part(colour, g, start.x, start.y, start.z);
  }

  build() {
    const g = new T.BufferGeometry();
    g.setIndex(this.indices);
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colours, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// A single outward-facing wheel is instanced four times, including both
// offset rim lips and the twist in each split spoke.
function wheelGeometry(radius: number, van: boolean) {
  const b = new Batch();
  const disc = (colour: number, x: number, r: number, depth: number) =>
    b.part(colour, new T.CylinderGeometry(r, r, depth, 28).rotateZ(half), x, 0, 0);
  const lip = van ? .205 : .228;
  disc(tire, 0, radius, .165);
  b.part(0x202326, new T.TorusGeometry(radius - .036, .036, 6, 28).rotateY(half), .08, 0, 0);
  disc(0x1a1e21, .092, radius - .041, .033);
  disc(silver, .109, lip, .015);
  disc(black, .118, lip - .012, .008);
  disc(0x545c64, .122, lip - .046, .006);
  const count = van ? 6 : 9;
  for (let i = 0; i < count; i++) {
    const a = 2 * PI * i / count;
    const at = (u: number, r: number): Point => [.131, r * cos(a) - u * sin(a), r * sin(a) + u * cos(a)];
    const w = van ? .037 : .022;
    b.quad(0xd7dadc, at(-w, .042), at(-w + .012, lip - .006), at(w + .01, lip - .006), at(w, .042));
    b.quad(steel, at(w, .042), at(w + .01, lip - .006), at(w + .024, lip - .012), at(w + .01, .05));
  }
  disc(0xadb3bb, .13, .068, .018);
  disc(dark, .142, .035, .006);
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * PI / 5;
    b.part(black, new T.CylinderGeometry(.007, .007, .006, 5).rotateZ(half), .14, .05 * cos(a), .05 * sin(a));
  }
  return b.build();
}

// Original die-cast roundel and shield motifs scaled to their grille surrounds.
function crest(b: Batch, van: boolean, y: number, z: number, back = false) {
  const s = back ? 1 : -1;
  const size = back ? .069 : .091;
  const at = (x: number, h: number): Point => [x * size, y + h * size, z + s * .009];
  if (van) {
    b.part(0x14253a, new T.CylinderGeometry(size, size, .009, 24).rotateX(half), 0, y, z);
    b.part(silver, new T.TorusGeometry(size * .96, .007, 5, 24), 0, y, z + s * .006);
    for (const f of directions) {
      b.rod(silver, at(f * .45, .8), at(0, .06), .007);
      b.rod(silver, at(f * .83, .35), at(f * .37, -.68), .007);
      b.rod(silver, at(f * .37, -.68), at(0, -.005), .007);
    }
  } else {
    for (const f of directions) {
      b.quad(0x102958, at(0, 1), at(f * .86, .83), at(f * .61, -.41), at(0, -.98));
      b.rod(silver, at(0, 1), at(f * .86, .83), .008);
      b.rod(silver, at(f * .86, .83), at(f * .61, -.41), .008);
      b.rod(silver, at(f * .61, -.41), at(0, -.98), .008);
    }
    b.rod(silver, at(-.27, .62), at(-.27, -.33), .008);
    b.rod(silver, at(-.27, -.33), at(.33, -.33), .008);
    b.rod(silver, at(.18, .71), at(.18, -.58), .004);
  }
}

function numberPlate(b: Batch, z: number, y: number, van: boolean) {
  const dir = Math.sign(z);
  b.box(black, 0, y, z, .496, .129, .009);
  b.box(0xf8f6eb, 0, y, z + dir * .005, .472, .111, .007);
  for (const x of [-.216, .216]) b.box(0x185aa9, x, y, z + dir * .01, .036, .106, .004);
  // Fictional T27 series stamped as short enamel strips.
  const chars = van ? [0x01, 0x5b, 0x07, 0x3f, 0x66, 0x7d] : [0x01, 0x5b, 0x07, 0x06, 0x3f, 0x6f];
  chars.forEach((mask, i) => {
    const x = dir * ((i - 2.5) * .056 + (i < 3 ? -.011 : .011));
    if (i === 0) b.box(0x111820, x, y, z + dir * .011, .007, .068, .003);
    const digits = [[0, .034], [.019, .017], [.019, -.017], [0, -.034], [-.019, -.017], [-.019, .017], [0, 0]];
    digits.forEach(([u, v], j) => {
      if (mask & (1 << j)) b.box(0x111820, x + dir * u, y + v, z + dir * .011, !u ? .042 : .007, !u ? .007 : .036, .003);
    });
  });
}

export function buildCoachwork(kind: StreetVehicleKind) {
  const medical = kind === 'ambulance', van = kind !== 'lancia';
  const body = new Batch(), head = new Batch(), brake = new Batch();
  const paint = medical ? white : van ? 0x92989e : 0x6d747d, edge = van ? 0xa7afb4 : 0x89929d;
  const r = van ? .343 : .352, front = van ? -1.563 : -1.526, rear = van ? 1.558 : 1.53;
  const waist = van ? 1.097 : .953, roof = van ? 1.925 : 1.485, top = roof - .073;
  const baseZ = van ? -1.872 : -1.276, crownZ = van ? -1.307 : -.507;
  const rearZ = van ? 2.355 : 1.68, backZ = medical ? .018 : van ? 2.256 : .947;
  const pivot = van ? -1.107 : -1.066, end = van ? -.036 : .042;
  const sill = van ? .327 : .272, upper = van ? .825 : .709;
  const sideX = (y: number) => T.MathUtils.lerp(.871, upper, (y - waist) / (top - waist));
  const arch = r + .052;

  // Waist and sill profiles pinch in at each end. The actual side panels
  // follow the tyre openings, with a continuous lip and dark inner arch.
  const taper = (z: number) => 1 - .085 * T.MathUtils.smoothstep(Math.abs(z), 2.02, 2.48);
  const sidePoint = (s: number, z: number, y: number, pad = 0): Point => {
    const crown = .012 * Math.sin(Math.PI * (y - sill) / (waist - sill));
    return [s * ((.91 + crown) * taper(z) + pad), y, z];
  };
  const mould = (b: Batch, s: number, a: number, z: number, hi: number, lo: number, colour: number, pad = 0) => {
    b.quad(colour, sidePoint(s, a, lo, pad), sidePoint(s, z, lo, pad), sidePoint(s, z, hi, pad), sidePoint(s, a, hi, pad));
  };
  function sidePanel(b: Batch, s: number, a: number, z: number, lo1: number, lo2: number) {
    const ridge = waist - .136;
    b.quad(paint, sidePoint(s, a, lo1), sidePoint(s, z, lo2), sidePoint(s, z, ridge), sidePoint(s, a, ridge));
    mould(b, s, a, z, ridge + .024, ridge, edge);
    mould(b, s, a, z, waist - .046, ridge + .024, paint);
    b.quad(edge, sidePoint(s, a, waist - .046), sidePoint(s, z, waist - .046),
      [s * .875 * taper(z), waist, z], [s * .875 * taper(a), waist, a]);
    if (Math.max(lo1, lo2) < sill + .018) {
      const trim = sill + (van ? .18 : .165);
      mould(b, s, a, z, trim + .058, trim - .054, dark, .013);
      mould(b, s, a, z, trim + .058, trim + .038, van ? steel : silver, .014);
      mould(b, s, a, z, sill + .018, sill - .045, rubber, .003);
      mould(b, s, a, z, sill + .034, sill + .018, steel, .003);
    }
  }
  function wing(s: number, axle: number, a: number, z: number) {
    sidePanel(body, s, a, axle - arch, sill, sill);
    let lastZ = axle - arch, lastY = r;
    for (let i = 1; i <= 18; i++) {
      const angle = PI * i / 18;
      const nextZ = axle - arch * cos(angle), nextY = r + arch * sin(angle);
      sidePanel(body, s, lastZ, nextZ, lastY, nextY);
      const lip = (u: number, y: number, f: number): Point => [s * (.925 + f * .004), r + (y - r) * (1 + f * .072), axle + (u - axle) * (1 + f * .072)];
      body.quad(van ? dark : edge, lip(lastZ, lastY, 0), lip(nextZ, nextY, 0), lip(nextZ, nextY, 1), lip(lastZ, lastY, 1));
      body.quad(black, lip(lastZ, lastY, 0), lip(nextZ, nextY, 0), [s * .67, nextY, nextZ], [s * .67, lastY, lastZ]);
      lastZ = nextZ; lastY = nextY;
    }
    sidePanel(body, s, axle + arch, z, sill, sill);
  }

  // Tint is opaque. A narrow painted horizon gives the windows depth even
  // when the mobile renderer has no reflection map.
  function glass(b: Batch, a: Point, c: Point, d: Point, e: Point) {
    const bands = [0, .16, .41, .48, .64, .95, 1];
    const shades = [0x080b10, 0x10161b, 0x1c252c, 0x121921, 0x1c242c, 0x10171c];
    const along = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    for (let i = 0; i < shades.length; i++) {
      const lo = bands[i], hi = bands[i + 1];
      b.quad(shades[i], along(a, e, lo), along(c, d, lo), along(c, d, hi), along(a, e, hi));
    }
  }
  const sideGlass = (b: Batch, s: number, z0: number, z1: number, z2: number, z3: number) => {
    const a: Point = [s * .871, waist, z0], c: Point = [s * .871, waist, z1];
    const d: Point = [s * upper, top, z2], e: Point = [s * upper, top, z3];
    glass(b, a, c, d, e);
    b.rod(rubber, a, c, .023);
    b.rod(black, c, d, .034);
    b.rod(black, d, e, .03);
    b.rod(black, e, a, .026);
    if (!van) {
      b.rod(silver, [s * .888, waist - .003, z0], [s * .888, waist - .003, z1], .012);
      b.rod(silver, [s * (upper + .021), top, z2], [s * (upper + .021), top, z3], .01);
    }
  };

  // Dark floor pan, trimmed door apertures and visible front seat backs.
  body.box(black, 0, sill - .029, 0, 1.616, .167, 2.149, .036);
  body.box(black, 0, .393, 0, 1.393, .336, 4.584, .041);
  if (!medical) body.box(dark, 0, waist - .23, (end + 1.23) / 2, 1.742, .432, 1.23 - end, .045);
  body.box(rubber, 0, waist - .122, pivot - .193, 1.748, .232, .383, .049);
  for (const s of directions) {
    body.box(steel, s * .826, sill + .008, -.513, .178, .042, 1.123);
    body.box(black, s * .808, (waist + sill) / 2, pivot - .041, .168, waist - sill, .067);
    body.box(black, s * .798, (waist + sill) / 2, end + .031, .186, waist - sill, .059);
    const base = van ? .645 : .485;
    body.box(0x2e3031, s * .448, base, -.469, .513, .147, .499, .064);
    body.part(0x242527, new RoundedBoxGeometry(.512, .526, .168, 1, .072).rotateX(-.17), s * .448, base + .218, -.214);
    body.box(0x353638, s * .448, base + .559, -.176, .313, .179, .169, .067);
    for (const u of [-.117, .117]) body.box(steel, s * .448 + u, base + .472, -.18, .012, .128, .012);
  }
  body.part(0x181a1a, new T.TorusGeometry(.172, .019, 6, 20).rotateX(-.35), -.433, waist - .023, -.873);
  body.box(black, -.433, waist - .023, -.889, .27, .096, .057);

  // Each door has its own frame, full window, weatherstrip, handle and
  // mirror. Nothing in the stationary shell fills the door opening.
  const doors = directions.map(s => {
    const b = new Batch();
    sidePanel(b, s, pivot + .007, end - .007, sill, sill);
    b.box(dark, s * .871, (waist + sill) / 2 - .024, (pivot + end) / 2, .067, waist - sill - .048, end - pivot - .019);
    b.box(rubber, s * .801, sill + .336, -.51, .088, .063, .45, .02);
    sideGlass(b, s, pivot + .014, end - .018, end - .036, van ? pivot + .004 : crownZ + .034);
    b.box(black, s * .922, waist - .119, end - .195, .024, .058, .239, .021);
    b.box(van ? paint : silver, s * .94, waist - .105, end - .193, .034, .037, .193, .016);
    b.box(rubber, s * .874, waist + .039, pivot + .116, .086, .083, .162, .02);
    b.box(paint, s * .91, waist + .115, pivot + .14, .14, van ? .172 : .106, .128, .036);
    b.box(black, s * .916, waist + .114, pivot + .204, .128, van ? .151 : .089, .019, .009);
    b.box(0x7d95a4, s * .916, waist + .114, pivot + .215, .109, van ? .126 : .071, .012);
    b.box(0xfcbd62, s * .967, waist + .104, pivot + .093, .014, .017, .094);
    return b.build().translate(-s * .905, 0, -pivot);
  });

  for (const s of directions) {
    wing(s, front, -2.381, pivot);
    wing(s, rear, .253, 2.378);
    sidePanel(body, s, end, .253, sill, sill);
    body.box(black, s * .925, (waist + sill) / 2, end, .009, waist - sill - .024, .012);
    body.box(black, s * .925, (waist + sill) / 2, pivot, .009, waist - sill - .024, .012);
    const rearDoor = van ? 1.191 : 1.029;
    body.box(dark, s * .926, (waist + sill) / 2, rearDoor, .011, waist - sill - .04, .013);
    body.box(black, s * .923, waist - .121, rearDoor - .17, .023, .062, .215, .012);
    body.box(van ? paint : silver, s * .942, waist - .106, rearDoor - .17, .028, .033, .163, .011);
    body.box(rubber, s * .923, waist - .191, pivot - .112, .014, .043, .114, .006);
    head.box(0xffbf67, s * .932, waist - .19, pivot - .112, .01, .024, .093);
    if (van) {
      // Recessed sliding-door runner, lower footboard and roof channels.
      body.box(rubber, s * .923, waist - .201, 1.744, .023, .043, 1.041);
      body.box(steel, s * .938, waist - .195, 1.744, .009, .015, 1.026);
      body.box(dark, s * .86, sill - .064, .012, .185, .057, 2.094, .018);
      body.box(steel, s * .955, sill - .062, .012, .011, .021, 2.014);
      sideGlass(body, s, baseZ + .064, pivot - .033, pivot - .028, crownZ + .049);
      if (!medical) {
        body.box(steel, s * .638, roof + .002, .48, .019, .007, 3.154);
        sideGlass(body, s, end + .041, 1.131, 1.124, end + .04);
        sideGlass(body, s, 1.179, 2.289, 2.184, 1.176);
        body.box(rubber, s * .806, roof - .028, .525, .029, .034, 3.313);
      }
    } else {
      body.quad(paint, [s * .875, waist, baseZ], [s * .876, waist, pivot], [s * .73, top, crownZ], [s * .728, top, crownZ - .01]);
      sideGlass(body, s, end + .037, .952, .811, end + .021);
      sideGlass(body, s, .979, 1.329, .929, .864);
      body.quad(paint, [s * .873, waist, 1.327], [s * .875, waist, rearZ], [s * upper, top, backZ], [s * upper, top, .911]);
      body.rod(edge, [s * .872, waist, 1.344], [s * upper, top, .926], .031);
    }
    body.rod(paint, [s * .863, waist, baseZ], [s * upper, top, crownZ], van ? .063 : .046);
    body.rod(edge, [s * .808, waist, baseZ - .012], [s * (upper - .032), top, crownZ - .009], .019);
    if (!medical) body.rod(paint, [s * .862, waist, rearZ], [s * upper, top, backZ], van ? .083 : .054);
    body.rod(black, [s * .87, waist, end], [s * upper, top, end], .053);
    body.rod(edge, [s * upper, top + .022, crownZ], [s * upper, top + .022, backZ], .04);
  }

  // A lightly crowned windshield, folded perimeter and inset rear glass.
  for (const [nose, foot, crown] of [[true, baseZ, crownZ], [false, rearZ, backZ]] as const) {
    if (medical && !nose) continue;
    const curve = nose ? -.035 : .024;
    const pane = (u: number, y: number, z: number): Point => [sideX(y) * u, y, z + curve * (1 - u * u)];
    for (let j = -3; j < 3; j++) {
      const a = j / 3, b = (j + 1) / 3;
      glass(body, pane(a, waist, foot), pane(b, waist, foot), pane(b, top, crown), pane(a, top, crown));
    }
    body.rod(rubber, [-.857, waist, foot], [.857, waist, foot], .023);
  }
  body.box(paint, 0, roof - .046, (backZ + crownZ) / 2, upper * 2 + .025, .093, backZ - crownZ + .092, .044);
  if (!van) body.box(0x19212b, 0, roof + .003, -.021, 1.143, .009, .672);
  for (const s of directions) {
    body.rod(black, [s * .078, waist + .054, baseZ + .004], [s * .706, waist + .062, baseZ + .015], .012);
    body.rod(black, [s * .123, waist + .018, baseZ - .019], [s * .39, waist + .054, baseZ + .006], .008);
  }
  buildEnds(body, head, brake, van, paint, edge, waist, sill, baseZ, rearZ, roof, medical);
  return {
    body: body.build(), head: head.build(), brake: brake.build(), doors,
    wheel: wheelGeometry(r, van), r, front, rear, pivot
  };
}

// Distinct nose lengths, belt heights, lamp clusters and boot profiles.
function buildEnds(b: Batch, head: Batch, brake: Batch, van: boolean, paint: number, edge: number,
  waist: number, sill: number, baseZ: number, rearZ: number, roof: number, medical: boolean) {
  const lamp = van ? .859 : .748;
  for (const sign of directions) {
    if (medical && sign > 0) continue;
    const tip = sign * 2.39;
    const glass = sign < 0 ? baseZ : rearZ;
    // Curved skirt joins the corners of the wings. Inset the central core
    // between the wheel arches so the outer tread never intersects a door.
    b.box(dark, 0, .346, sign * 2.178, 1.708, .285, .56, .067);
    b.box(paint, 0, waist - .223, sign * 2.21, 1.692, .448, .41, .061);
    b.box(paint, 0, .45, sign * 2.287, 1.783, .298, .392, .083);
    b.box(0x424952, 0, sill + .162, sign * 2.429, 1.706, .117, .122, .053);
    b.box(silver, 0, sill + .192, sign * 2.487, 1.574, .014, .012);
    b.box(dark, 0, .235, sign * 2.32, 1.702, .073, .278, .031);
    if (!(van && sign === 1)) {
      const span = Math.abs(tip - glass);
      b.box(dark, 0, waist - .142, (tip + glass) / 2, 1.68, .223, span);
      // Four stamped folds define a central ridge and tapered shoulders.
      const line = (u: number, t: number): Point => [
        u * (.875 - .043 * t), waist + .024 * (1 - u * u) - .022 * t + (Math.abs(u) === .72 ? .019 : 0),
        glass + t * (tip - glass)
      ];
      const folds = [-1, -.72, -.65, 0, .65, .72, 1];
      for (let i = 0; i + 1 < folds.length; i++) {
        const u = folds[i], v = folds[i + 1];
        b.quad(i === 1 || i === 4 ? edge : paint, line(u, 0), line(v, 0), line(v, 1), line(u, 1));
        b.quad(paint, line(u, 1), line(v, 1), [v * .805, waist - .101, sign * 2.416], [u * .805, waist - .101, sign * 2.416]);
      }
      for (const s of directions) {
        b.rod(dark, line(s * .72, 0), line(s * .72, 1), .005);
        b.rod(edge, line(s, 0), line(s, 1), .013);
      }
    }
  }
  // Inset grille and metal surrounds, alternating van rails or saloon fins.
  b.box(silver, 0, lamp - .017, -2.423, .884, van ? .277 : .316, .053, .026);
  b.box(black, 0, lamp - .019, -2.45, .838, van ? .236 : .274, .026, .012);
  if (van) {
    for (let i = -1; i <= 1; i++)b.box(steel, 0, lamp - .022 + i * .067, -2.469, .832, .019, .018);
  } else {
    for (let i = -9; i <= 9; i++)b.box(0xa6adb0, i * .043, lamp - .026, -2.469, .012, .243, .016);
    b.box(silver, 0, lamp + .128, -2.461, .84, .021, .026);
  }
  crest(b, van, lamp, -2.483);
  b.box(black, 0, .356, -2.481, 1.017, .155, .028, .014);
  for (let i = -1; i <= 1; i++)b.box(0x4b5257, 0, .351 + i * .037, -2.498, .979, .01, .004);
  numberPlate(b, -2.485, van ? .558 : .474, van);
  for (const s of directions) {
    const x = .648 * s;
    b.box(0x21292f, x, lamp, -2.417, .417, van ? .239 : .191, .048, .024);
    b.box(0x88969c, x, lamp, -2.442, .376, van ? .191 : .151, .017, .008);
    for (const dx of [-.084, .046]) {
      const cx = x + s * dx;
      b.part(black, new T.CylinderGeometry(.063, .063, .02, 16).rotateX(half), cx, lamp, -2.453);
      b.part(silver, new T.TorusGeometry(.048, .009, 5, 14), cx, lamp, -2.466);
      head.part(0xfffae9, new T.CylinderGeometry(.037, .037, .019, 14).rotateX(half), cx, lamp, -2.467);
    }
    head.box(0xcfeeff, x, lamp + .063, -2.467, .343, .015, .016);
    head.box(0xdff7ff, x + s * .166, lamp + .03, -2.467, .017, .082, .016);
    head.box(0xff9429, s * .83, lamp - .025, -2.464, .018, .058, .013);
    b.box(black, s * .676, .366, -2.477, .276, .111, .022, .011);
    b.box(silver, s * .676, .32, -2.492, .251, .01, .009);
    head.box(0xc8d6df, s * .688, .383, -2.492, .114, .031, .014);
    b.box(dark, s * .648, .268, 2.458, .216, .059, .048);
    b.box(steel, s * .648, .277, 2.484, .217, .016, .009);
  }
  if (medical) {
    // An open deck for the stretcher. The medical conversion owns the
    // extended side panels, lights, moving doors and loading ramp.
    for (const side of directions) brake.box(white,side*.903,.876,2.86,.113,.228,.016);
    return;
  }
  if (van) {
    b.box(paint, 0, .778, 2.391, 1.672, .646, .134, .035);
    b.box(paint, 0, waist + .013, 2.399, 1.579, .048, .124, .023);
    b.box(paint, 0, roof - .05, 2.292, 1.722, .097, .263, .044);
    b.box(dark, 0, .944, 2.461, .759, .041, .023);
    for (const s of directions) {
      b.box(dark, s * .667, 1.147, 2.39, .016, 1.42, .032);
      b.box(black, s * .775, .99, 2.413, .174, .528, .112, .046);
      b.box(red, s * .775, .99, 2.463, .157, .503, .027, .013);
      brake.box(white, s * .775, 1.143, 2.481, .128, .153, .017);
      b.box(0xdee0e0, s * .775, 1.023, 2.481, .129, .068, .014);
      brake.box(white, s * .775, .849, 2.481, .128, .165, .017);
    }
    brake.box(white, 0, roof - .069, 2.431, .499, .027, .013);
    b.rod(black, [-.388, 1.268, 2.387], [.276, 1.297, 2.389], .013);
  } else {
    b.box(paint, 0, .754, 2.395, 1.541, .382, .098, .036);
    b.box(silver, 0, .85, 2.446, 1.321, .041, .012);
    b.box(edge, 0, .938, 2.402, 1.582, .031, .068, .014);
    for (const s of directions) {
      b.box(silver, s * .757, .731, 2.423, .192, .367, .081, .032);
      b.box(red, s * .757, .731, 2.464, .17, .343, .027, .012);
      brake.box(white, s * .757, .793, 2.48, .143, .171, .014);
      brake.box(white, s * .757, .618, 2.48, .143, .071, .014);
      b.box(silver, s * .757, .682, 2.482, .143, .033, .009);
    }
    brake.box(white, 0, waist + .011, 1.699, .41, .025, .021);
  }
  numberPlate(b, van ? 2.464 : 2.449, van ? .767 : .671, van);
  crest(b, van, van ? 1.014 : .853, van ? 2.478 : 2.462, true);
}
