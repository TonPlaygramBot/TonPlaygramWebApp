import type { BusinessRoom } from './BusinessRoom';

// Two pressure bays beyond the yellow line. Keep the visitor's entire
// walking area on the dry side of the trench drain.
export const WASH_LANES = [-0.61, -5.21];
export const CAR_Z = -3.46;
const steel = 0x395067,
  cyan = 0x16bccc,
  blue = 0x14517b,
  yellow = 0xffba34;

export function furnishWash(r: BusinessRoom, name: string, night: number) {
  const part = r.part.bind(r),
    { box } = r;
  box(steel, -2.4, -0.058, -1.8, 10.8, 0.1, 10.8);
  for (let i = -12; i < 5; i++) {
    for (let j = -11; j < 6; j++) {
      const wet = j < -2;
      part('stone', wet ? 0x708994 : 0xb7c5c9, i * 0.62, -0.01, j * 0.62, 0.615, 0.02, 0.615);
    }
  }
  box(0x304558, -2.4, 3.81, -1.8, 10.8, 0.14, 10.8);
  box(0xd8e8ed, -2.4, 1.9, -6.97, 10.8, 3.8, 0.1);
  for (const x of [-7.55, 2.9]) {
    box(0xd9e3e6, x, 1.9, -1.8, 0.12, 3.8, 10.8);
    for (let i = 0; i < 16; i++)
      box(blue, x - 0.07 * Math.sign(x), 0.68, -6.54 + i * 0.65, 0.04, 1.36, 0.643);
    box(cyan, x - 0.07 * Math.sign(x), 1.48, -1.8, 0.05, 0.09, 10.8);
  }
  part('glow', night > 0.55 ? 0x1e3241 : 0xbadce5, -2.4, 1.89, 3.5, 10.8, 3.8, 0.12);
  for (let i = 0; i < 10; i++) box(steel, 2.85 - i * 1.14, 1.89, 3.4, 0.08, 3.8, 0.07);
  for (const z of [-6.3, -3.52, -0.74, 2.04]) {
    box(steel, -2.4, 3.6, z, 10.8, 0.28, 0.13);
    part('glow', 0xe4faff, -2.4, 3.45, z, 10.6, 0.035, 0.09);
  }
  for (const [index, x] of WASH_LANES.entries()) {
    const post = x + 2.52;
    box(blue, x, 1.12, -6.85, 4.6, 2.2, 0.14);
    box(cyan, x, 2.28, -6.85, 4.6, 0.08, 0.14);
    r.sign(index ? '02   /   LAVAZH' : name.toLocaleUpperCase('sq') || 'LAVAZH', x, 2.82, -6.8, 3.1, 0.55);
    for (let i = 0; i < 14; i++) box(steel, x - 2.2 + i * 0.33, 1.06, -6.78, 0.012, 2.12, 0.02);
    // Swivelling ceiling rail and drop coupling to the worker's hose.
    box(steel, x + 2.19, 3.4, -2.8, 0.32, 0.085, 1.85);
    part('round', yellow, x + 2.19, 3.3, -2.8, 0.13, 0.22, 0.13);
    box(steel, post, 1.77, -3.96, 0.23, 3.54, 0.24);
    box(blue, post, 1.07, -3.78, 0.56, 1.88, 0.36);
    box(0x1b2c33, post, 1.49, -3.58, 0.43, 0.6, 0.059);
    part('glow', 0x3be7db, post, 1.63, -3.54, 0.32, 0.11, 0.029);
    for (let i = -1; i <= 1; i++)
      part(
        'round',
        [0x8befcb, yellow, 0xf25638][i + 1],
        post + i * 0.13,
        1.38,
        -3.53,
        0.072,
        0.044,
        0.072,
        Math.PI / 2
      );
    for (let j = 0; j < 5; j++) part('ring', 0x1d2a35, post, 0.75, -3.56 + j * 0.028, 0.43, 0.61, 0.18);
    box(steel, x, 0.009, -1.21, 4.59, 0.016, 0.2);
    for (let j = 0; j < 62; j++) box(0x94a1a9, x - 2.27 + j * 0.074, 0.019, -1.21, 0.041, 0.008, 0.18);
    box(yellow, x, 0.003, -1.05, 4.56, 0.004, 0.064);
    for (const sign of [-1, 1]) {
      box(0xf3eed7, x + sign * 1.13, 0.003, CAR_Z, 0.063, 0.004, 4.45);
      part('glow', 0xd8ffff, x + sign * 1.52, 3.4, CAR_Z, 0.1, 0.04, 5.24);
    }
    // Contact, puddles and long reflections below the strip lights.
    part('shade', 0x142531, x, 0.013, CAR_Z, 2.8, 0.001, 5.7);
    part('shade', 0x152533, x, 0.014, CAR_Z, 2.1, 0.001, 4.71);
    part('shade', 0x081723, x + 2.05, 0.012, -1.83, 0.84, 0.001, 0.76);
    for (let j = 0; j < 16; j++)
      part(
        'shade',
        j % 4 ? 0x607b87 : 0xc1e7ed,
        x - 1.4 + r.random() * 3,
        0.008,
        -1.7 - r.random() * 3.9,
        0.1 + r.random() * 0.43,
        0.001,
        0.42 + r.random() * 0.89
      );
  }
  r.build();
}
