// Offline reference export. The game keeps the player's existing dye.
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { makeRoyalYarn, YARN_SIZE } from '../../webapp/src/pages/Games/poolRoyaleWeave.js';

const sharp = createRequire(new URL('../../webapp/package.json', import.meta.url))('sharp');
const output = new URL('./samples/', import.meta.url);
await mkdir(output, { recursive: true });

for (const game of ['pool', 'snooker']) {
  const { height, normal, roughness } = makeRoyalYarn(game === 'snooker');
  const count = YARN_SIZE * YARN_SIZE;
  const mask = new Uint8Array(3 * count);
  for (let i = 0; i < count; i++) {
    mask.fill(Math.round(255 * (0.82 + 0.18 * height[i])), i * 3, i * 3 + 3);
  }
  const raw = (data, channels) => sharp(data, { raw: { width: YARN_SIZE, height: YARN_SIZE, channels } });
  const maps = {
    albedo: raw(mask, 3).withIccProfile('srgb'),
    normal: raw(normal, 4).removeAlpha(),
    roughness: raw(roughness.filter((_, i) => i % 2 === 1), 1).toColourspace('b-w')
  };
  for (const [name, image] of Object.entries(maps)) {
    const file = new URL(game + '-' + name + '.png', output);
    const info = await image.png().toFile(file.pathname);
    console.log(file.pathname, info.size);
  }
}
