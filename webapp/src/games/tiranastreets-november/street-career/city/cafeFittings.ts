import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import type { BusinessRoom } from './BusinessRoom';
import { shopReference } from './localShop';
import { bakeCafeLight } from './cafeLight';

const black = 0x252226,
  brass = 0xc99351,
  china = 0xfff5df;
const palettes = {
  harli: {
    floor: 0xdabe9b,
    wall: 0xffe3b8,
    seat: 0xd49526,
    shade: 0xb37644,
    table: 0xffe2b2
  },
  harli20: {
    floor: 0xaaa9a4,
    wall: 0xe3e1dc,
    seat: 0x64848b,
    shade: 0xf6efde,
    table: 0xffebcc
  },
  sophie: {
    floor: 0xd7aa8b,
    wall: 0xf0c8a1,
    seat: 0xe76724,
    shade: black,
    table: 0xa68b7c
  },
  mon: {
    floor: 0xb6a591,
    wall: 0xdd966e,
    seat: 0x974329,
    shade: black,
    table: 0xc7ad91
  },
  mulliri: {
    floor: 0xbda389,
    wall: 0xe5ceae,
    seat: 0x436353,
    shade: 0x40352f,
    table: 0xe1b27a
  }
};

// Match only reviewed references. An unrecognised coffee shop keeps its own
// seeded colour, without borrowing another venue's identity or signage.
export function cafeStyle(door: BusinessDoor, accent: number) {
  if (door.kind !== 'cafe') return;
  const ref = shopReference(door);
  const known =
    ref === 'harli' || ref === 'harli20' || ref === 'sophie' || ref === 'mon' || ref === 'mulliri';
  const palette = known
    ? palettes[ref]
    : {
        floor: 0xd7c9b2,
        wall: 0xe9e2d3,
        seat: accent,
        shade: black,
        table: 0xffdfae
      };
  return { ...palette, ref, counter: ref === 'sophie' ? 0x185054 : accent };
}
type Cafe = NonNullable<ReturnType<typeof cafeStyle>>;

// The espresso bays use the existing shelf space behind the attendant.
// Replace the bar's bottles rather than layering objects in front of them.
export function coffeeShelf(r: BusinessRoom, c: Cafe, x: number, y: number) {
  const { box } = r;
  const base = y + 0.0235;
  box(0x473329, x, y + 0.25, -3.248, 0.89, 0.45, 0.022);
  for (const dx of [-0.44, 0.44]) r.part('wood', c.table, x + dx, y + 0.25, -3.076, 0.026, 0.453, 0.36);
  if (y === 1.45) {
    // Graduated tins with metal lids and inset paper bands.
    for (let i = -1; i <= 1; i++) {
      const tx = x + i * 0.25,
        h = 0.31 - Math.abs(i) * 0.056;
      r.part('round', i === 0 ? c.counter : 0x99643e, tx, base + h / 2, -3.056, 0.208, h, 0.208);
      r.part('round', brass, tx, base + h + 0.013, -3.056, 0.213, 0.026, 0.213);
      box(china, tx, base + h / 2, -2.955, 0.108, 0.1, 0.014);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const tx = x + (i - 1.5) * 0.2;
      const tint = [0xe6bc81, c.counter, c.seat, 0x874630][(i + (y > 1 ? 2 : 0)) % 4];
      const h = i % 2 ? 0.262 : 0.236;
      box(tint, tx, base + h / 2, -3.076, 0.17, h, 0.15);
      box(tint, tx, base + h + 0.021, -3.031, 0.17, 0.084, 0.025, -0.76);
      box(black, tx, base + h + 0.054, -3.06, 0.175, 0.014, 0.032);
      box(china, tx, base + 0.13, -2.998, 0.13, 0.086, 0.008);
      box(black, tx, base + 0.13, -2.992, 0.066, 0.014, 0.006);
    }
  }
}

export function cafeCounter(r: BusinessRoom, c: Cafe, night: number) {
  r.setCafeLight(bakeCafeLight(night, c.ref === 'harli' ? 1.734 : 1.83, c.ref === 'mon' ? 1.16 : 1.78));
  const { box } = r;
  // A brass foot rail and its wall brackets stay inside the counter's
  // collision clearance. The floor shadow is a contact, not a second block.
  r.part('round', brass, 0, 0.235, -1.092, 0.038, 4.33, 0.038, 0, 0, Math.PI / 2);
  for (const x of [-2.1, -1.05, 0, 1.05, 2.1]) r.part('metal', brass, x, 0.235, -1.143, 0.027, 0.035, 0.115);
  r.contact(0, 0, -1.092, 3.36, 0.13);
  // Two pairs of leaves and a split bean in relief. No brand artwork.
  r.part('round', brass, 0, 0.59, -1.184, 0.51, 0.028, 0.51, Math.PI / 2);
  r.part('round', c.shade, 0, 0.59, -1.166, 0.467, 0.016, 0.467, Math.PI / 2);
  for (const side of [-1, 1]) {
    r.part('fruit', china, side * 0.065, 0.59, -1.156, 0.12, 0.29, 0.032, 0, 0, -0.42);
    for (const y of [-0.065, 0.065])
      r.part('fruit', brass, side * 0.41, 0.59 + y, -1.192, 0.205, 0.061, 0.037, 0, 0, side * y * 4);
  }
  if (c.ref === 'harli' || c.ref === 'mon') return; // Existing grid and pendants.
  // Service lights flank the name and leave a clear sightline to the clerk.
  for (const side of [-1, 1]) {
    const x = 1.78 * side;
    box(black, x, 2.923, -1.51, 0.016, 0.354, 0.016);
    r.part('round', brass, x, 2.725, -1.51, 0.078, 0.084, 0.078);
    r.part('fruit', c.shade, x, 2.62, -1.51, 0.397, 0.208, 0.397);
    r.part('round', c.shade, x, 2.567, -1.51, 0.398, 0.106, 0.398);
    r.part('glow', 0xffe8b6, x, 2.506, -1.51, 0.253, 0.014, 0.253);
  }
}

// Upper gallery with lit cubbies on Barrikadave. Elsewhere a low bookshelf
// with loose volumes, framed by timber uprights and a warm reading light.
export function cafeWall(r: BusinessRoom, c: Cafe, side: number, night: number) {
  const { box } = r;
  const grid = c.ref === 'harli';
  const z0 = 0.856;
  const wood = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    r.part('wood', c.table, side * x, y, z, w, h, d);
  box(grid ? 0xeabd7c : 0x54392e, side * 2.674, 1.916, z0, 0.039, 1.281, 2.924);
  for (let i = 0; i <= (grid ? 5 : 2); i++)
    wood(2.56, 1.916, z0 - 1.45 + i * (grid ? 0.58 : 1.45), 0.212, 1.28, 0.028);
  for (const y of [1.29, 1.916, 2.542]) {
    wood(2.56, y, z0, 0.224, 0.036, 2.94);
    if (y === 1.29) continue;
    r.part('glow', night > 0.5 ? 0xffcd86 : 0xffe6b3, side * 2.478, y - 0.03, z0, 0.021, 0.022, 2.88);
    const base = y - 0.608;
    for (let j = 0; j < (grid ? 5 : 2); j++) {
      const z = z0 + (grid ? (j - 2) * 0.58 : (j - 0.5) * 1.45);
      if (grid) {
        const h = 0.24 + r.random() * 0.115;
        box(j % 2 ? c.counter : 0xf0dbb0, side * 2.56, base + h / 2, z, 0.125, h, 0.213);
        box(brass, side * 2.493, base + h * 0.52, z, 0.012, 0.086, 0.145);
        continue;
      }
      const dir = y < 2 === (j === 0) ? 1 : -1;
      for (let k = 0; k < 6; k++) {
        const h = 0.237 + r.random() * 0.109,
          p = z + dir * (0.59 - k * 0.088);
        box(
          [c.counter, 0xa85a38, 0xe0c390, 0x53706b][(k + j) % 4],
          side * 2.546,
          base + h / 2,
          p,
          0.18,
          h,
          0.081
        );
        box(brass, side * 2.452, base + h - 0.056, p, 0.009, 0.022, 0.063);
      }
      // Ceramic planters set well back from walkers.
      const p = z - dir * 0.36;
      r.part('round', china, side * 2.558, base + 0.083, p, 0.183, 0.166, 0.183);
      for (let i = -1; i <= 1; i++)
        r.part(
          'fruit',
          i === 0 ? 0x77994b : 0x496a3d,
          side * 2.55,
          base + 0.248,
          p + i * 0.068,
          0.09,
          i === 0 ? 0.247 : 0.213,
          0.079,
          i * 0.67
        );
    }
  }
}

// The wall bench extends inward from the dado. Its obstacle reaches the
// same aisle edge as the original two chairs and leaves room for the door.
export function cafeTable(
  r: BusinessRoom,
  c: Pick<Cafe, 'seat' | 'table'> & { ref?: Cafe['ref'] },
  side: number,
  z: number
) {
  const { box } = r;
  const bench = c.ref === 'harli';
  const x = side * (bench ? 1.734 : 1.83);
  r.contact(x, 0, z, 0.57, 0.57);
  if (bench) {
    box(black, side * 2.363, 0.195, z, 0.495, 0.39, 1.582);
    box(c.seat, side * 2.33, 0.432, z, 0.553, 0.117, 1.602);
    for (let j = -4; j <= 4; j++)
      box(c.seat, side * 2.554, 0.808, z + j * 0.178, 0.134, 0.676, 0.173, 0, 0, -side * 0.09);
    r.part('round', c.table, x, 0.762, z, 0.747, 0.062, 0.747);
    r.footprint(side * 1.994, z, 1.273, 1.645);
  } else {
    r.part('wood', c.table, x, 0.762, z, 0.892, 0.062, 0.698);
    const colour = c.ref === 'sophie' && z > 1 ? 0xd59f6a : c.seat;
    for (const dir of [-1, 1]) {
      const center = z + dir * 0.58;
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          box(black, x + a * 0.211, 0.212, center + b * 0.162, 0.032, 0.429, 0.032, b * -0.09, 0, a * 0.09);
          // Each tilted leg ends 19 mm outboard of its centre.
          r.contact(x + a * 0.23, 0, center + b * 0.181, 0.11, 0.11);
        }
        box(black, x + a * 0.211, 0.591, center + dir * 0.154, 0.031, 0.221, 0.033, dir * -0.079);
      }
      box(colour, x, 0.464, center, 0.525, 0.106, 0.426);
      // A wraparound back with a separate upholstered pad and contrast welt.
      box(colour, x, 0.78, center + dir * 0.186, 0.52, 0.281, 0.078, dir * -0.085);
      box(c.table, x, 0.686, center + dir * 0.221, 0.49, 0.012, 0.012);
      for (const a of [-1, 1]) box(colour, x + a * 0.246, 0.601, center + dir * 0.043, 0.071, 0.186, 0.321);
    }
    r.footprint(x, z, 0.945, 1.645);
  }
  return x;
}
