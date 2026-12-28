// Same diagonal weave and fibre noise for the first-frame sample and the
// full-size cloth. The dyed colour and fallback bump share one RGBA image.
const CLOTH_TEXTURE_INTENSITY = 2.28;
const CLOTH_SOFT_BLEND = 0.34;
const THREAD_PITCH = (12 * 1.48) / 0.76;
const COS = Math.cos(Math.PI / 4);
const SIN = Math.sin(Math.PI / 4);
const TAU = 2 * Math.PI;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const clamp255 = v => clamp(v, 0, 255);

export function fillPoolCloth(data, size, { shadow, base, accent, highlight, sparkleScale, strayScale, yarnRelief = false }, step = 1, from = 0, to = size) {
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
  // A repeated bump/colour map needs the same limiting field on both
  // sides of the tile. Blend only a narrow boundary band with the periodic
  // extension of the original weave: the central cloth and fibre pitch stay
  // unchanged. The same sampling works for sliced worker/fallback rows.
  const extent = size * step;
  const seamWidth = Math.min(extent * 0.25, Math.max(THREAD_PITCH * 1.5, step * 2));
  const seamWeight = (distance) => {
    if (distance >= seamWidth) return 0;
    const t = distance / seamWidth;
    return 0.5 * (1 - t * t * (3 - 2 * t));
  };
  let red = 0, green = 0, blue = 0;
  const sample = (x, y, weight) => {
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
    const nap = clamp(
      softness * 0.16 +
        sparkle * 0.22 +
        hairWeave * 0.2 +
        tonal * 0.28 +
        bias * 0.18,
      0,
      1
    );
    // In the PBR cloth the yarn normals supply the directional light.
    // Keep the dye near the mean nap instead of baking the same highlights
    // twice. The low resolution preview otherwise aliases into rows of dots.
    const shade = yarnRelief ? 0.38 + (nap - 0.38) * 0.25 : nap;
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
    red += r * weight;
    green += g * weight;
    blue += b * weight;
  };
  for (let row = from; row < to; row++) {
    const y = row * step;
    const wy = seamWeight(Math.min(y, extent - y));
    const oppositeY = y < extent * 0.5 ? y + extent : y - extent;
    for (let column = 0; column < size; column++) {
      const x = column * step;
      const wx = seamWeight(Math.min(x, extent - x));
      const oppositeX = x < extent * 0.5 ? x + extent : x - extent;
      red = green = blue = 0;
      sample(x, y, (1 - wx) * (1 - wy));
      if (wx) sample(oppositeX, y, wx * (1 - wy));
      if (wy) sample(x, oppositeY, (1 - wx) * wy);
      if (wx && wy) sample(oppositeX, oppositeY, wx * wy);
      const idx = (row * size + column) * 4;
      data[idx] = red;
      data[idx + 1] = green;
      data[idx + 2] = blue;
      data[idx + 3] = 255;
    }
  }
}

// The same periodic height field as docs/qa171-billiards/{pool,snooker}.ptex.
// A tightly crossed worsted weave for Pool, longer brushed nap for Snooker.
// Unlike the tint, relief must not disappear when the dye has very little red.
export const YARN_SIZE = 128;
export function makeRoyalYarn(snooker) {
  const size = YARN_SIZE;
  const height = new Float32Array(size * size);
  const normal = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 2);
  const cycles = snooker ? 7 : 8;
  for (let y = 0; y < size; y++) {
    const py = y * TAU * cycles / size;
    for (let x = 0; x < size; x++) {
      const px = x * TAU * cycles / size;
      const u = px + py, v = px - py;
      const over = 0.5 + 0.5 * Math.sin(px) * Math.sin(py);
      const thread = (1 - over) * Math.cos(u) + over * Math.cos(v);
      const fibre = snooker
        ? Math.cos(4 * px + 0.6 * Math.sin(py / cycles))
        : (1 - over) * Math.cos(3 * u + 0.5 * Math.sin(v)) + over * Math.cos(3 * v + 0.5 * Math.sin(u));
      height[y * size + x] = 0.5 + (snooker ? 0.21 * thread + 0.18 * fibre : 0.32 * thread + 0.13 * fibre);
    }
  }
  // Tangent-space +Y, flipY=false. Take both differences across the wrap.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const nx = height[y * size + (x + size - 1) % size] - height[y * size + (x + 1) % size];
      const ny = height[((y + size - 1) % size) * size + x] - height[((y + 1) % size) * size + x];
      const scale = 127.5 / Math.sqrt(1 + nx * nx + ny * ny);
      normal[i * 4] = Math.round(127.5 + nx * scale);
      normal[i * 4 + 1] = Math.round(127.5 + ny * scale);
      normal[i * 4 + 2] = Math.round(127.5 + scale);
      normal[i * 4 + 3] = 255;
      roughness[i * 2 + 1] = Math.round(255 * (0.98 - 0.12 * height[i]));
    }
  }
  return { normal, roughness, height };
}
