import type { BusinessKind } from '../../../tirana-street-life/businessDoor.mjs';
import type { BusinessRoom } from './BusinessRoom';

const dark = 0x21272a,
  steel = 0xb4b9b6,
  cream = 0xfff1d8,
  brass = 0xb68847;

// Two working bays below the fascia. The nearest edge is behind the clerk,
// leaving the centre, the wall shelves and the sign clear in portrait.
export function fitBackbar(r: BusinessRoom, kind: BusinessKind, accent: number) {
  const { box } = r;
  const cold = kind === 'grocery' || kind === 'produce' || kind === 'deli' || kind === 'gelato';
  const coffee = kind === 'cafe';
  if (!cold && !['cafe', 'bar', 'bakery', 'dining', 'pharmacy', 'apparel', 'tech'].includes(kind)) return;
  const frame = cold || kind === 'pharmacy' ? 0xe7ede9 : kind === 'dining' ? steel : dark;

  for (const side of [-1, 1]) {
    const x = side * 0.9;
    box(frame, x, 0.468, -3.016, 1.15, 0.936, 0.34);
    box(dark, x, 0.958, -3.002, 1.16, 0.044, 0.364);
    if (cold) {
      chiller(r, x, side);
    } else if (coffee || kind === 'bar') {
      drinks(r, x, coffee);
    } else if (kind === 'bakery') {
      oven(r, x, side);
    } else if (kind === 'dining') {
      kitchen(r, x, side);
    } else if (kind === 'pharmacy') {
      drawers(r, x, accent);
    } else if (kind === 'apparel') {
      outfit(r, x, side > 0 ? accent : 0x588497);
    } else if (kind === 'tech') {
      television(r, x, side);
    }
  }
}

function drinks(r: BusinessRoom, x: number, coffee: boolean) {
  const { box } = r;
  const timber = 0x744327;
  // The shelf cantilevers from a recessed niche, with a low brass guard.
  box(0x3f2c28, x, 1.45, -3.145, 1.15, 0.942, 0.06);
  for (const dx of [-0.557, 0.557]) box(timber, x + dx, 1.448, -3.017, 0.036, 0.94, 0.31);
  box(timber, x, 1.43, -3.017, 1.1, 0.04, 0.31);
  r.part('glow', 0xffd390, x, 1.402, -2.893, 1.06, 0.017, 0.018);
  for (const base of [0.98, 1.45]) {
    box(brass, x, base + 0.057, -2.865, 1.12, 0.014, 0.017);
    r.contact(x, base, -3, 0.91, 0.16);
  }
  if (coffee) {
    // Rolled paper bags of beans and sleeves of stacked takeaway cups.
    for (let j = 0; j < 5; j++) {
      const px = x + (j - 2) * 0.206;
      const c = [0x9c482b, 0x467168, 0xb47e43, 0x5d3c34][(x < 0 ? j : j + 2) % 4];
      box(c, px, 1.59, -3.018, 0.177, 0.28, 0.149);
      box(c, px, 1.752, -3.034, 0.177, 0.09, 0.032, -0.47);
      box(brass, px, 1.798, -3.055, 0.183, 0.024, 0.044);
      box(cream, px, 1.59, -2.941, 0.133, 0.117, 0.009);
      r.part('fruit', 0x703b27, px, 1.598, -2.935, 0.048, 0.073, 0.012, 0, 0, -0.48);
      const h = 0.218 + (j % 3) * 0.053;
      r.part('round', cream, px, 0.98 + h / 2, -3, 0.148, h, 0.148);
      r.part('round', c, px, 1.071, -3, 0.15, 0.079, 0.15);
      for (let k = 0; k < 3; k++) box(steel, px, 0.973 + h - k * 0.026, -2.939, 0.109, 0.009, 0.026);
    }
  } else {
    // Inverted stemware hanging by its foot under the bottle shelf.
    box(brass, x, 1.379, -2.991, 1.12, 0.018, 0.092);
    for (let j = 0; j < 6; j++) {
      const px = x + (j - 2.5) * 0.171;
      const c = [0x437052, 0x8d3c25, 0xbd8128][j % 3];
      r.part('round', c, px, 1.569, -3, 0.125, 0.238, 0.125);
      r.part('round', c, px, 1.747, -3, 0.051, 0.119, 0.051);
      box(cream, px, 1.557, -2.939, 0.091, 0.097, 0.016);
      r.part('round', steel, px, 1.397, -2.991, 0.095, 0.017, 0.095);
      box(steel, px, 1.327, -2.991, 0.014, 0.141, 0.014);
      r.part('fruit', 0x9eafb2, px, 1.208, -2.991, 0.121, 0.143, 0.121);
      r.part('round', cream, px, 1.155, -2.991, 0.114, 0.011, 0.114);
    }
  }
}

function oven(r: BusinessRoom, x: number, side: number) {
  const { box } = r;
  for (const y of [1.21, 1.672]) {
    // Two independently lit baking decks, pull handles and side controls.
    box(steel, x, y, -3.01, 1.14, 0.46, 0.346);
    const center = x - side * 0.084;
    box(dark, center, y, -2.831, 0.918, 0.394, 0.027);
    box(0x562613, center, y - 0.033, -2.812, 0.853, 0.231, 0.012);
    r.part('glow', 0xffad4d, center, y + 0.063, -2.803, 0.823, 0.022, 0.009);
    for (let j = -2; j <= 2; j++) {
      const px = center + j * 0.162;
      r.part('fruit', j % 2 ? 0xd78336 : 0xe9aa57, px, y - 0.09, -2.797, 0.145, 0.11, 0.048);
      for (const dx of [-0.023, 0.023])
        box(cream, px + dx, y - 0.066, -2.778, 0.01, 0.044, 0.008, 0, 0, -0.49);
    }
    for (const dx of [-0.333, 0.333]) box(steel, center + dx, y + 0.138, -2.78, 0.035, 0.037, 0.084);
    box(steel, center, y + 0.138, -2.735, 0.737, 0.034, 0.034);
    const panel = x + side * 0.466;
    box(dark, panel, y, -2.83, 0.142, 0.395, 0.024);
    r.part('glow', 0xff6a28, panel, y + 0.117, -2.815, 0.089, 0.052, 0.01);
    for (const dy of [-0.106, 0.013])
      r.part('round', steel, panel, y + dy, -2.804, 0.079, 0.04, 0.079, Math.PI / 2);
  }
}

function kitchen(r: BusinessRoom, x: number, side: number) {
  const { box } = r;
  box(0x384548, x, 1.45, -3.14, 1.15, 0.94, 0.06);
  box(steel, x, 1.82, -3.004, 1.15, 0.177, 0.353);
  // Order slips clipped to the rail beside the heat lamp.
  for (let j = 0; j < 3; j++) {
    const px = x + side * (0.102 + j * 0.152);
    box(cream, px, 1.656, -2.82, 0.131, 0.215, 0.012, 0, 0, (j - 1) * 0.084);
    for (let i = 0; i < 4; i++)
      box(0x615c51, px, 1.594 + i * 0.034, -2.812, i % 2 ? 0.091 : 0.065, 0.009, 0.007);
  }
  box(dark, x, 1.77, -2.807, 1.143, 0.028, 0.025);
  const pass = x - side * 0.269;
  box(dark, pass, 1.648, -2.996, 0.017, 0.179, 0.017);
  r.part('fruit', brass, pass, 1.513, -2.996, 0.312, 0.194, 0.312);
  r.part('round', brass, pass, 1.458, -2.996, 0.318, 0.096, 0.318);
  r.part('glow', 0xffd88d, pass, 1.402, -2.996, 0.212, 0.018, 0.212);
  r.part('round', steel, pass, 1.1, -3, 0.323, 0.24, 0.323);
  r.part('round', dark, pass, 1.226, -3, 0.338, 0.018, 0.338);
  box(steel, pass, 1.248, -3, 0.118, 0.029, 0.038);
  for (const dir of [-1, 1]) box(dark, pass + dir * 0.195, 1.151, -3, 0.079, 0.04, 0.08);
  for (let j = 0; j < 7; j++)
    r.part('round', cream, x + side * 0.224, 0.998 + 0.036 * j, -3, 0.328, 0.031, 0.328);
  for (const dx of [-0.269, 0.224]) r.contact(x + side * dx, 0.98, -3, 0.315, 0.284);
}

function chiller(r: BusinessRoom, x: number, side: number) {
  const { box } = r;
  box(0x38515b, x, 1.451, -3.136, 1.15, 0.941, 0.067);
  box(steel, x, 1.899, -2.987, 1.15, 0.043, 0.367);
  for (const dx of [-0.549, 0.549]) {
    box(steel, x + dx, 1.434, -2.986, 0.054, 0.911, 0.37);
    r.part('glow', 0xdbf8ff, x + dx, 1.434, -2.796, 0.021, 0.883, 0.017);
  }
  for (const bottom of [0.98, 1.426]) {
    box(steel, x, bottom, -2.976, 1.061, 0.036, 0.343);
    r.contact(x, bottom + 0.018, -2.959, 0.94, 0.18);
    for (let j = 0; j < 6; j++) {
      const px = x + (j - 2.5) * 0.163;
      const c = [0x438f9a, 0xb85536, 0xd2a434, 0x67965c][Math.floor(j / 3) + (side > 0 ? 2 : 0)];
      if (bottom > 1) {
        // Cartons with folded tops, seams and two-colour print.
        box(cream, px, bottom + 0.166, -2.982, 0.144, 0.296, 0.161);
        box(c, px, bottom + 0.179, -2.897, 0.145, 0.167, 0.015);
        box(cream, px, bottom + 0.195, -2.887, 0.083, 0.029, 0.008);
        for (const dir of [-1, 1])
          box(cream, px, bottom + 0.341, -2.982 + dir * 0.04, 0.144, 0.018, 0.101, dir * 0.643);
        box(c, px, bottom + 0.377, -2.978, 0.145, 0.022, 0.016);
      } else {
        r.part('round', c, px, bottom + 0.153, -2.965, 0.137, 0.27, 0.137);
        r.part('round', cream, px, bottom + 0.322, -2.965, 0.071, 0.069, 0.071);
        box(cream, px, bottom + 0.154, -2.901, 0.097, 0.105, 0.015);
      }
    }
  }
  const pull = x - side * 0.461;
  for (const dy of [-0.156, 0.156]) box(dark, pull, 1.43 + dy, -2.803, 0.169, 0.03, 0.086);
  box(dark, pull, 1.43, -2.758, 0.034, 0.369, 0.037);
}

function drawers(r: BusinessRoom, x: number, accent: number) {
  const { box } = r;
  box(0x445857, x, 1.45, -3.031, 1.15, 0.943, 0.291);
  for (let j = -1; j <= 1; j++) {
    const px = x + j * 0.373;
    for (let row = 0; row < 5; row++) {
      const y = 1.078 + row * 0.184;
      // One partly withdrawn drawer breaks up the bank of label pulls.
      const z = x > 0 && row === 2 && j === 1 ? -2.805 : -2.866;
      box(0xf5faf6, px, y, z - 0.061, 0.364, 0.173, 0.122);
      box(accent, px, y, z + 0.008, 0.166, 0.057, 0.028);
      box(cream, px, y, z + 0.023, 0.121, 0.021, 0.006);
    }
  }
}

function outfit(r: BusinessRoom, x: number, colour: number) {
  const { box } = r;
  // Suspend the hanger from the wall. Show the front of a shirt here,
  // leaving the sleeves and hems visible edge-on along the side rails.
  box(brass, x, 1.873, -3.037, 0.036, 0.036, 0.29);
  r.part('ring', brass, x, 1.855, -2.962, 0.088, 0.088, 0.068);
  box(brass, x, 1.805, -2.962, 0.013, 0.054, 0.018);
  box(colour, x, 1.387, -2.962, 0.492, 0.661, 0.089);
  for (const dir of [-1, 1]) {
    box(brass, x + dir * 0.124, 1.734, -2.962, 0.283, 0.031, 0.053, 0, 0, -dir * 0.382);
    box(colour, x + dir * 0.285, 1.412, -2.967, 0.139, 0.558, 0.082, 0, 0, dir * 0.219);
    box(cream, x + dir * 0.348, 1.14, -2.967, 0.14, 0.086, 0.084, 0, 0, dir * 0.219);
    box(cream, x + dir * 0.061, 1.684, -2.904, 0.071, 0.147, 0.029, 0, 0, -dir * 0.678);
  }
  box(cream, x, 1.358, -2.915, 0.027, 0.596, 0.009);
  for (let j = 0; j < 5; j++) box(brass, x, 1.164 + j * 0.095, -2.909, 0.014, 0.014, 0.009);
  box(cream, x + 0.137, 1.522, -2.914, 0.119, 0.019, 0.012);
}

function television(r: BusinessRoom, x: number, side: number) {
  const { box } = r;
  box(steel, x, 1, -2.988, 0.506, 0.04, 0.246);
  box(dark, x, 1.104, -2.988, 0.139, 0.186, 0.044);
  box(dark, x, 1.483, -2.988, 1.13, 0.66, 0.069);
  // A daylight and dusk version of the same city on the demo screens.
  const day = side < 0;
  r.part('glow', day ? 0x81c6d6 : 0xae7187, x, 1.483, -2.948, 1.079, 0.594, 0.014);
  r.part('fruit', day ? 0xfff4ad : 0xff9e4c, x + 0.24, day ? 1.632 : 1.487, -2.934, 0.224, 0.224, 0.015);
  for (let j = -4; j <= 4; j++) {
    const px = x + j * 0.118;
    const h = 0.145 + (((j + 4) * 3) % 7) * 0.048;
    box(day ? 0x466574 : 0x323449, px, 1.188 + h / 2, -2.919, 0.117, h, 0.016);
    if (!day)
      for (const dx of [-0.026, 0.026])
        r.part('glow', 0xffc791, px + dx, 1.137 + h, -2.909, 0.024, 0.032, 0.007);
  }
  r.contact(x, 0.98, -2.988, 0.485, 0.23);
}
