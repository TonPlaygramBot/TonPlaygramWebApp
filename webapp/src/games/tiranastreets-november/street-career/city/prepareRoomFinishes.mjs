// Offline only. Run from this directory with the locked webapp Sharp dependency.
// Both sources are CC0 1.0 from Poly Haven, https://polyhaven.com/license
// https://polyhaven.com/a/oak_veneer_01 and https://polyhaven.com/a/marble_01
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const scans =
  '../../../../../public/assets/external/dl.polyhaven.org/file/ph-assets/Textures/jpg/';
await sharp(path(scans + '2k/oak_veneer_01/oak_veneer_01_diff_2k.jpg'))
  .resize(512)
  .webp({ quality: 88 })
  .toFile(path('counterOak.webp'));

// Take the insides of sixteen stones, excluding the photograph's grout.
// Centres are measured on a 512 px proxy. Physical joints are already in
// the floor plan. Bake a light edge bevel and preserve the room's own tint.
const centres = [
  [84, 53],
  [254, 53],
  [405, 53],
  [462, 53],
  [131, 164],
  [295, 164],
  [432, 164],
  [76, 283],
  [231, 283],
  [363, 283],
  [106, 410],
  [216, 410],
  [366, 410],
  [458, 410],
  [181, 164],
  [416, 283]
];
const src = await sharp(path(scans + '4k/marble_01/marble_01_diff_4k.jpg'))
  .resize(1024, 1024)
  .greyscale()
  .raw()
  .toBuffer();
const raster = Buffer.alloc(512 * 512);
centres.forEach(([cx, cy], n) => {
  const dx = (n % 4) * 128,
    dy = (n >> 2) * 128;
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 128; i++) {
      const edge = Math.min(i, j, 127 - i, 127 - j);
      const tone = src[(2 * cy + j - 64) * 1024 + 2 * cx + i - 64];
      const value =
        226 + 1.7 * (tone - 171) - (edge === 0 ? 35 : edge === 1 ? 12 : 0);
      raster[(dy + j) * 512 + dx + i] = Math.max(
        95,
        Math.min(255, Math.round(value))
      );
    }
});
await sharp(raster, { raw: { width: 512, height: 512, channels: 1 } })
  .webp({ quality: 78 })
  .toFile(path('insetStone.webp'));
