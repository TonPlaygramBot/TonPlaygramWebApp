// Regenerate the bundled card images after changing their source artwork.
// Run manually with node webapp/scripts/generate-catalog-thumbnails.mjs.
import { mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import catalog from '../src/config/gamesCatalog.js';
import { gameThumbnails } from '../src/config/gameAssets.js';

const directory = '/assets/icons/game-covers/';
const path = (uri) => fileURLToPath(new URL('../public' + uri, import.meta.url));
await mkdir(path(directory), { recursive: true });

let before = 0, after = 0;
for (const { slug, image } of catalog) {
  const output = gameThumbnails[slug];
  if (!output?.startsWith(directory)) continue;
  // Pool's lobby has its own artwork, distinct from its fallback SVG.
  const source = path(slug === 'poolroyale' ? '/assets/icons/Pool Royal game logo.png' : image);
  const { size } = await sharp(source)
    .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 })
    .toFile(path(output));
  before += (await stat(source)).size;
  after += size;
}
console.log('Catalog cover bytes', { before, after });
