import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { sha256, vendorInventory, verifyManifest } from './downloader.mjs';
import { readPinnedThumbnail } from './pinnedThumbnails.mjs';

const { sourcePins } = JSON.parse(await readFile(new URL('./source-lock.json', import.meta.url), 'utf8'));
const sources = [
  'fabric_leather_01', 'wood_peeling_paint_weathered',
  'dark_wood', 'gallinera_table', 'plastic_monobloc_chair_01', 'wood_table_001', 'rosewood_veneer1'
].map(
  name => `https://cdn.polyhaven.com/asset_img/thumbs/${name}.png?width=256&height=256`
);

test('Render cold import uses the exact pinned previews with no CDN requests', async t => {
  const outputDir = await mkdtemp(path.join(os.tmpdir(), 'render-pinned-previews-'));
  t.after(() => rm(outputDir, { recursive: true, force: true }));
  let networkCalls = 0;
  const inventory = { groups: sources.map(source => ({ id: source, candidates: [source], essential: true })) };
  const manifest = await vendorInventory(inventory, {
    outputDir, sourcePins, frozenLockfile: true, minFreeBytes: 0,
    fetchImpl: async () => { networkCalls++; throw new Error('CDN must not be used'); },
  });
  assert.equal(manifest.complete, true);
  assert.equal(manifest.assets.length, sources.length);
  assert.equal(networkCalls, 0);
  for (const { sourceUrl, sourceSha256, url } of manifest.assets) {
    assert.equal(sourceSha256, sourcePins[sourceUrl]);
    assert.equal(sha256(await readFile(path.join(outputDir, url.replace('/assets/external/', '')))), sourceSha256);
  }
  assert.equal((await verifyManifest(outputDir, { inventory, sourcePins })).ok, true);
});

test('wrong bundled preview bytes fail against the existing source pin', async () => {
  for (const url of sources) {
    await assert.rejects(
      readPinnedThumbnail(url, sourcePins[url], async () => Buffer.from('incorrect preview')),
      /differs from frozen source pin/
    );
  }
});

test('recovered public previews retain their original PNG dimensions and frozen hashes', async () => {
  const dimensions = {
    dark_wood: [256, 256],
    gallinera_table: [255, 179],
    plastic_monobloc_chair_01: [173, 256],
    wood_table_001: [256, 256],
    rosewood_veneer1: [256, 256]
  };
  for (const [name, size] of Object.entries(dimensions)) {
    const url = `https://cdn.polyhaven.com/asset_img/thumbs/${name}.png?width=256&height=256`;
    const pinned = await readPinnedThumbnail(url, sourcePins[url]);
    assert.equal(pinned.contentType, 'image/png');
    assert.deepEqual([...pinned.bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.deepEqual([pinned.bytes.readUInt32BE(16), pinned.bytes.readUInt32BE(20)], size);
    assert.equal(sha256(pinned.bytes), sourcePins[url]);
  }
});
