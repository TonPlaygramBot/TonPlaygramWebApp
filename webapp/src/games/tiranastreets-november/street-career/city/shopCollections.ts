import type { BusinessRoom } from './BusinessRoom';

// Local re-creations. Only SPAR's shelving, pendants and crates have a
// photographic precedent. See docs/tirana-business-186/referenca.md.
// All displays use the existing sign texture slot and the room's batches.
const collections = {
  spar: [0x137345, 'SPAR', 'BULMET  ·  SALLAMERI'],
  big: [0xb02b23, 'Big Market', 'Fruta dhe perime  ·  Pije'],
  conad: [0xb02227, 'Conad', 'Bulmet  ·  Konserva'],
  kmy: [0x1d5150, 'KMY', 'Shije aziatike  ·  Pije'],
  mulliri: [0x673622, 'Mulliri', 'Kafe në kokrra  ·  Kafe e bluar'],
  digitalb: [0x174f71, 'DigitAlb', 'Televizion  ·  Sport'],
  digicom: [0x105c78, 'Digicom', 'Internet me fibër optike'],
  western: [0x29292d, 'Western Union', 'Transferta parash']
} as const;
type Collection = keyof typeof collections;
export function isCollection(ref?: string): ref is Collection {
  return !!ref && Object.prototype.hasOwnProperty.call(collections, ref);
}
export function collectionColour(ref: Collection) {
  return collections[ref][0];
}
const cream = 0xfff5e1,
  black = 0x212328,
  honey = 0xf3b642;
export function collectionWall(r: BusinessRoom, ref: Collection) {
  const { box } = r;
  const [accent, title, section] = collections[ref];
  const retail = ref === 'spar' || ref === 'big' || ref === 'conad' || ref === 'kmy';
  const coffee = ref === 'mulliri';
  const bg = retail ? 0xedece5 : coffee ? 0xd5ad86 : 0x333b44;
  box(bg, 0, 1.51, -3.24, 3.08, 3.02, 0.1);
  box(accent, 0, 2.35, -3.1, 3.08, 0.69, 0.18);
  // One locally typeset fascia per room, no fetched photos or logos.
  r.panel(0, 2.35, -3.004, 3.04, 0.65, 160, (ctx) => {
    ctx.fillStyle = '#' + accent.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 768, 160);
    ctx.textAlign = 'center';
    ctx.fillStyle = ref === 'western' ? '#ffcf23' : '#fffaf3';
    ctx.font = 'bold 78px system-ui';
    ctx.fillText(title, 384, 84, 690);
    if (retail) {
      ctx.fillStyle = '#fff9ee';
      ctx.fillRect(0, 99, 768, 61);
      ctx.fillStyle = '#13161a';
    }
    ctx.font = 'bold 40px system-ui';
    ctx.fillText(section, 384, 144, 730);
  });
  r.part('glow', cream, 0, 1.993, -3.026, 2.94, 0.018, 0.049);
  if (retail || coffee) {
    const frame = coffee ? 0x48291e : 0xb0b9b8;
    for (const x of [-1.47, 0, 1.47]) box(frame, x, 1.445, -3.057, 0.053, 1.07, 0.265);
    for (let row = 0; row < 3; row++) {
      const y = 0.929 + 0.354 * row;
      box(frame, 0, y, -3.047, 2.91, 0.032, 0.277);
      for (let i = 0; i < 14; i++) {
        const x = (i - 6.5) * 0.204;
        const tint = coffee ? [0xaf562a, 0x63341a, 0x3f5248] : [0x396d58, 0x5d8eaa, 0xe6a542, 0xbd4731];
        const c = tint[(Math.floor(i / 3) + row) % tint.length];
        const h = coffee ? 0.264 : 0.203 + ((row + i * 3) % 5) * 0.021;
        box(coffee ? c : cream, x, y + 0.016 + h / 2, -3.048, 0.163, h, 0.153);
        box(coffee ? cream : c, x, y + 0.133, -2.966, 0.139, 0.097, 0.015);
        box(c, x, y + 0.009 + h, -3.05, 0.167, 0.022, 0.158);
        if (retail && i % 2 === 0) box(honey, x, y, -2.9, 0.113, 0.043, 0.016);
      }
    }
    if (ref === 'spar' || coffee)
      for (const x of [-1.235, 1.235]) {
        box(black, x, 2.844, -1.55, 0.011, 0.49, 0.011);
        r.part('round', black, x, 2.561, -1.55, 0.186, 0.117, 0.186);
        r.part('round', black, x, 2.491, -1.55, 0.283, 0.048, 0.283);
        r.part('glow', cream, x, 2.46, -1.55, 0.173, 0.018, 0.173);
      }
  } else {
    // The recessed bays and service shelves leave space behind the clerk.
    const trim = ref === 'western' ? 0xffc625 : 0x69c3d4;
    for (const side of [-1, 1]) {
      const x = side * 0.991;
      for (const y of [1.02, 1.48]) {
        box(black, x, y, -3.05, 0.904, 0.046, 0.277);
        for (let i = 0; i < 4; i++) {
          const px = x + (i - 1.5) * 0.19;
          box(i % 2 ? trim : cream, px, y + 0.159, -3.046, 0.164, 0.272, 0.158);
          box(black, px, y + 0.134, -2.962, 0.139, 0.068, 0.014);
        }
      }
      box(trim, side * 1.495, 1.31, -3.13, 0.038, 1.396, 0.11);
    }
  }
}

function produce(r: BusinessRoom, spar: boolean) {
  const { box } = r;
  for (const k of [0, 1]) {
    const x = 0.537 + k * 0.515,
      crate = spar ? 0x087944 : 0x805131;
    box(crate, x, 1.064, -1.478, 0.49, 0.038, 0.422);
    for (const s of [-1, 1]) {
      for (const y of [1.107, 1.17]) box(crate, x, y, -1.478 + s * 0.204, 0.49, 0.044, 0.018);
      box(crate, x + s * 0.235, 1.132, -1.478, 0.022, 0.139, 0.392);
    }
    // Two staggered layers, picked and stacked once at room creation.
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++) {
        const px = x + (i - 1.5) * 0.105,
          pz = -1.48 + (j - 1) * 0.113;
        const tomato = k === 0;
        const colour = tomato ? (i % 2 ? 0xd43718 : 0xb82719) : spar ? 0x8a3144 : 0x709034;
        r.part('fruit', colour, px, 1.14, pz, 0.11, 0.113, 0.115);
        if (i < 3 && j < 2) {
          r.part('fruit', colour, px + 0.054, 1.222, pz + 0.059, 0.11, 0.105, 0.11);
          box(0x426121, px + 0.054, 1.274, pz + 0.059, 0.029, 0.012, 0.016, 0, i, 0);
        }
      }
    box(black, x + 0.124, 1.176, -1.254, 0.137, 0.087, 0.016);
    for (const y of [1.169, 1.194]) box(cream, x + 0.124, y, -1.244, 0.083, 0.007, 0.006);
  }
}

export function collectionCounter(r: BusinessRoom, ref: Collection) {
  const { box } = r;
  const disc = (color: number, x: number, y: number, z: number, d: number, h: number) =>
    r.part('round', color, x, y, z, d, h, d);
  switch (ref) {
    case 'spar':
    case 'big':
      produce(r, ref === 'spar');
      break;
    case 'kmy':
    case 'conad': {
      const jars = ref === 'conad';
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 5; i++) {
          const x = 0.414 + 0.182 * i,
            z = -1.592 + 0.207 * j;
          if (jars) {
            disc(i % 2 ? 0x7c8536 : 0x9f431b, x, 1.161, z, 0.149, 0.232);
            disc(cream, x, 1.142, z, 0.155, 0.097);
            disc(0x436234, x, 1.292, z, 0.157, 0.03);
            box(honey, x, 1.135, z + 0.079, 0.076, 0.056, 0.012);
          } else {
            // Instant noodle cups and sauce bottles.
            const c = i % 2 ? 0x9d291b : 0xeb9227;
            if (!j) {
              disc(0x4d291b, x, 1.184, z, 0.102, 0.278);
              disc(c, x, 1.197, z, 0.108, 0.127);
              disc(black, x, 1.361, z, 0.067, 0.076);
            } else {
              disc(c, x, 1.113, z, 0.144, 0.136);
              disc(cream, x, 1.192, z, 0.157, 0.022);
              box(cream, x, 1.118, z + 0.073, 0.077, 0.048, 0.009);
            }
          }
        }
      break;
    }
    case 'mulliri': {
      // Stovetop coffee pot with a spout, stepped lids and open handle.
      const x = 0.525,
        z = -1.48;
      for (const [y, w, h] of [
        [1.1, 0.173, 0.11],
        [1.17, 0.138, 0.03],
        [1.246, 0.172, 0.122],
        [1.316, 0.185, 0.018]
      ])
        r.part('round', 0xbdb9ae, x, y, z, w, h, w);
      disc(black, x, 1.342, z, 0.046, 0.034);
      box(black, x + 0.148, 1.221, z, 0.031, 0.139, 0.036, 0, 0, 0.18);
      box(black, x + 0.114, 1.288, z, 0.087, 0.028, 0.035);
      box(0xbdb9ae, x - 0.087, 1.28, z, 0.037, 0.089, 0.067, 0, 0, 0.48);
      for (const cx of [0.831, 1.065]) {
        disc(cream, cx, 1.054, -1.39, 0.184, 0.018);
        disc(cream, cx, 1.101, -1.39, 0.107, 0.076);
        disc(0x442214, cx, 1.14, -1.39, 0.093, 0.004);
        r.part('fruit', cream, cx + 0.057, 1.112, -1.39, 0.048, 0.042, 0.019);
        box(cx < 1 ? 0x783514 : 0x534338, cx, 1.19, -1.659, 0.158, 0.29, 0.096);
        box(cream, cx, 1.174, -1.606, 0.119, 0.084, 0.013);
      }
      break;
    }
    case 'western':
      // Blank pads and a slip rack. No data, prices or financial actions.
      box(black, 0.792, 1.063, -1.47, 0.915, 0.036, 0.42);
      for (const x of [0.49, 0.79, 1.09]) {
        box(cream, x, 1.228, -1.585, 0.238, 0.294, 0.063);
        box(black, x, 1.34, -1.551, 0.189, 0.036, 0.01);
        for (let j = 0; j < 3; j++) box(0x887f74, x, 1.301 - j * 0.021, -1.551, 0.164, 0.005, 0.008);
      }
      box(0xffca12, 0.792, 1.157, -1.522, 0.91, 0.152, 0.045);
      box(cream, 0.664, 1.099, -1.354, 0.343, 0.036, 0.177);
      box(0xffcd12, 1.051, 1.092, -1.344, 0.203, 0.021, 0.022, 0, 0.31);
      break;
    case 'digicom':
      for (const x of [0.535, 0.997]) {
        const body = x < 0.6 ? cream : black;
        box(0x464c51, x, 1.077, -1.472, 0.424, 0.064, 0.333);
        box(body, x, 1.161, -1.452, 0.358, 0.104, 0.224);
        box(0x17181a, x, 1.161, -1.338, 0.283, 0.034, 0.012);
        for (let j = 0; j < 5; j++)
          r.part('glow', 0x66e7a1, x + (j - 2) * 0.041, 1.161, -1.329, 0.014, 0.012, 0.008);
        for (const side of [-1, 1])
          box(body, x + side * 0.137, 1.314, -1.578, 0.021, 0.409, 0.021, 0, 0, -side * 0.16);
      }
      break;
    case 'digitalb':
      box(black, 0.787, 1.065, -1.508, 0.54, 0.04, 0.252);
      box(black, 0.787, 1.129, -1.513, 0.099, 0.09, 0.043);
      box(black, 0.787, 1.391, -1.525, 0.922, 0.492, 0.038);
      // Original pitch diagram on a demonstration screen.
      box(0x1f5b34, 0.787, 1.391, -1.5, 0.891, 0.461, 0.015);
      for (let i = 0; i < 7; i++)
        box(i % 2 ? 0x3a804e : 0x4b8952, 0.787 + (i - 3) * 0.116, 1.391, -1.484, 0.116, 0.392, 0.019);
      for (const side of [-1, 1]) {
        box(cream, 0.787, 1.391 + side * 0.185, -1.469, 0.767, 0.007, 0.012);
        box(cream, 0.787 + side * 0.38, 1.391, -1.469, 0.007, 0.373, 0.012);
        for (let i = 0; i < 4; i++)
          r.part(
            'fruit',
            side === 1 ? 0xf95732 : cream,
            0.787 + side * (0.077 + 0.054 * i),
            1.28 + 0.07 * ((i * 3) % 4),
            -1.457,
            0.027,
            0.027,
            0.015
          );
      }
      box(cream, 0.787, 1.391, -1.469, 0.006, 0.373, 0.012);
      box(black, 0.682, 1.06, -1.271, 0.196, 0.03, 0.062);
      for (let i = 0; i < 5; i++)
        box(i === 0 ? 0xbe1c18 : cream, 0.614 + i * 0.03, 1.078, -1.271, 0.016, 0.008, 0.025);
      break;
  }
}
