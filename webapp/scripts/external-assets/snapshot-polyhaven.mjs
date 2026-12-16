// Run `node webapp/scripts/external-assets/snapshot-polyhaven.mjs` from the repo
// root after a successful online import and review of source-lock.json.
// This reads the raw metadata cache and complete manifest without fetching data.
import { readFile, writeFile } from 'node:fs/promises';
import { sha256 } from './downloader.mjs';
import {
  buildPolyhavenInventory,
  filterPolyhavenMetadata,
  resolvePolyhavenMetadata
} from './polyhaven-inventory.mjs';

const readJson = async file => JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
const { sourcePins } = await readJson('./source-lock.json');
const manifest = await readJson('../../public/assets/external/manifest.json');
if (manifest.complete !== true) throw new Error('A complete external asset manifest is required');

const available = new Set(Object.keys(manifest.urlMap));
const { groups, metadataRequests } = await buildPolyhavenInventory();
const requests = new Map(metadataRequests.map(request => [request.url, request]));
const lines = [];
for (const url of [...requests.keys()].sort()) {
  const request = requests.get(url);
  const raw = await readJson(`../../.cache/external-assets-metadata/${sha256(url)}.json`);
  const resolved = resolvePolyhavenMetadata(request, raw, groups);
  const body = filterPolyhavenMetadata(resolved.body, available);
  // Match the pre-rewrite bytes in vendorInventory. Preserve nested key order.
  const digest = sha256(`${JSON.stringify(body, null, 2)}\n`);
  if (digest !== sourcePins[url]) throw new Error(`Source lock mismatch: ${url} (SHA-256: ${digest})`);
  const replay = resolvePolyhavenMetadata(request, body, groups);
  if (JSON.stringify(replay) !== JSON.stringify(resolved)) {
    throw new Error(`Filtered metadata changes the resolved inventory for ${url}`);
  }
  lines.push(`    ${JSON.stringify(url)}: ${JSON.stringify(body)}`);
}

const snapshot = `{\n  "schemaVersion": 1,\n  "bodies": {\n${lines.join(',\n')}\n  }\n}\n`;
await writeFile(new URL('./polyhaven-metadata.json', import.meta.url), snapshot);
console.log(`Saved ${lines.length} verified Poly Haven metadata responses.`);
