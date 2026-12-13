// Same diagonal weave and fibre noise for the first-frame sample and the
// full-size cloth. The original colour and relief maps share one RGBA image.
const CLOTH_TEXTURE_INTENSITY = 2.28;
const CLOTH_SOFT_BLEND = 0.34;
const THREAD_PITCH = (12 * 1.48) / 0.76;
const COS = Math.cos(Math.PI / 4);
const SIN = Math.sin(Math.PI / 4);
const TAU = 2 * Math.PI;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const clamp255 = v => clamp(v, 0, 255);

export function fillPoolCloth(data, size, { shadow, base, accent, highlight, sparkleScale, strayScale }, step = 1, from = 0, to = size) {
  const hashNoise = (x, y, seedX, seedY, phase = 0) =>
    Math.sin((x * seedX + y * seedY + phase) * 0.02454369260617026) * 0.5 + 0.5;
  const fiberNoise = (x, y) =>
    hashNoise(x, y, 12.9898, 78.233, 1.5) * 0.7 +
    hashNoise(x, y, 32.654, 23.147, 15.73) * 0.2 +
    hashNoise(x, y, 63.726, 12.193, -9.21) * 0.1;
  const microNoise = (x, y) =>
    hashNoise(x, y, 41.12, 27.43, -4.5) * 0.5 +
    hashNoise(x, y, 19.71, 55.83, 23.91) * 0.5;
  const sparkleNoise = (x, y) =>
    hashNoise(x, y, 73.19, 11.17, 7.2) * 0.45 +
    hashNoise(x, y, 27.73, 61.91, -14.4) * 0.55;
  const strayWispNoise = (x, y) =>
    hashNoise(x, y, 91.27, 7.51, 3.3) * 0.6 +
    hashNoise(x, y, 14.91, 83.11, -5.7) * 0.4;
  const hairFiber = (x, y) => {
    const tuftSeed = hashNoise(x, y, 67.41, 3.73, -11.9);
    const straySeed = strayWispNoise(x + 13.7, y - 21.4);
    const dir = hashNoise(x, y, 5.19, 14.73, 8.2) * TAU;
    const wiggle = hashNoise(x, y, 51.11, 33.07, -6.9) * 2.5;
    const along = Math.sin(
      (x * Math.cos(dir) + y * Math.sin(dir)) * 0.042 + wiggle
    );
    const tuft = Math.pow(tuftSeed, 3.8);
    const stray = Math.pow(straySeed, 2.4);
    const filament = Math.pow(Math.abs(along), 1.6);
    const wisp = Math.pow(
      strayWispNoise(x * 0.82 - y * 0.63, y * 0.74 + x * 0.18),
      4.2
    );
    const crossNap = Math.pow(
      Math.abs(Math.cos((x - y) * 0.035 + wiggle * 0.42)),
      2.1
    );
    return clamp(
      tuft * 0.45 + stray * 0.22 + filament * 0.28 + wisp * 0.18 + crossNap * 0.25,
      0,
      1
    );
  };
  for (let row = from; row < to; row++) {
    const y = row * step;
    for (let column = 0; column < size; column++) {
      const x = column * step;
      const u = ((x * COS + y * SIN) / THREAD_PITCH) * TAU;
      const v = ((x * COS - y * SIN) / THREAD_PITCH) * TAU;
      const warp = 0.5 + 0.5 * Math.cos(u);
      const weft = 0.5 + 0.5 * Math.cos(v);
      const weave = Math.pow((warp + weft) * 0.5, 1.68);
      const cross = Math.pow(warp * weft, 0.9);
      const diamond = Math.pow(Math.abs(Math.sin(u) * Math.sin(v)), 0.6);
      const fiber = fiberNoise(x, y);
      const micro = microNoise(x + 31.8, y + 17.3);
      const sparkleRaw = sparkleNoise(x * 0.6 + 11.8, y * 0.7 - 4.1);
      const sparkle = clamp(
        0.5 + (sparkleRaw - 0.5) * sparkleScale,
        0,
        1
      );
      const fuzz = Math.pow(fiber, 1.2);
      const hairRaw = hairFiber(x, y);
      const hair = clamp(0.5 + (hairRaw - 0.5) * strayScale, 0, 1);
      const tonal = clamp(
        0.56 +
          (weave - 0.5) * 0.6 * CLOTH_TEXTURE_INTENSITY +
          (cross - 0.5) * 0.48 * CLOTH_TEXTURE_INTENSITY +
          (diamond - 0.5) * 0.54 * CLOTH_TEXTURE_INTENSITY +
          (fiber - 0.5) * 0.26 * CLOTH_TEXTURE_INTENSITY +
          (fuzz - 0.5) * 0.2 * CLOTH_TEXTURE_INTENSITY +
          (micro - 0.5) * 0.18 * CLOTH_TEXTURE_INTENSITY +
          (sparkle - 0.5) * 0.24 * CLOTH_TEXTURE_INTENSITY,
        0,
        1
      );
      const softness = Math.pow(Math.abs(Math.sin(u * 0.5)) * Math.abs(Math.sin(v * 0.5)), 1.3);
      const hairWeave = Math.pow(hair, 1.6) * 0.42 + softness * CLOTH_SOFT_BLEND * 0.6;
      const warpBias = Math.pow(Math.abs(Math.cos(u)), 1.4);
      const weftBias = Math.pow(Math.abs(Math.sin(v)), 1.4);
      const bias = Math.pow((warpBias + weftBias) * 0.5, 1.18);
      const shade = clamp(
        softness * 0.16 +
          sparkle * 0.22 +
          hairWeave * 0.2 +
          tonal * 0.28 +
          bias * 0.18,
        0,
        1
      );
      const baseMix = Math.pow(shade, 1.08);
      const accentMix = Math.pow(shade, 1.35);
      const highlightMix = Math.pow(shade, 1.5);
      const r =
        clamp255(shadow.r * (1 - baseMix) +
          base.r * baseMix * (1 - accentMix) +
          accent.r * accentMix * (1 - highlightMix) +
          highlight.r * highlightMix);
      const g =
        clamp255(shadow.g * (1 - baseMix) +
          base.g * baseMix * (1 - accentMix) +
          accent.g * accentMix * (1 - highlightMix) +
          highlight.g * highlightMix);
      const b =
        clamp255(shadow.b * (1 - baseMix) +
          base.b * baseMix * (1 - accentMix) +
          accent.b * accentMix * (1 - highlightMix) +
          highlight.b * highlightMix);
      const idx = (row * size + column) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
}
