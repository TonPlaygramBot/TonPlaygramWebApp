import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { readFrozenMetadata, resolveMetadata } from '../vendor-external-assets.mjs';
import { sha256 } from './downloader.mjs';
import { buildPolyhavenInventory, resolvePolyhavenMetadata } from './polyhaven-inventory.mjs';

const { sourcePins } = JSON.parse(await readFile(new URL('./source-lock.json', import.meta.url), 'utf8'));

test('frozen discovery resolves every current Poly Haven request and dependency offline', async (t) => {
  const inventory = await buildPolyhavenInventory();
  const requests = inventory.metadataRequests;
  assert.ok(requests.some(({ url }) => url.endsWith('/dining_chair_02')));
  const snapshot = await readFrozenMetadata(requests, sourcePins);
  assert.deepEqual(Object.keys(snapshot), requests.map(({ url }) => url).sort());

  const fetch = t.mock.method(globalThis, 'fetch', () => { throw new Error('unexpected network request'); });
  const result = await resolveMetadata({ ...inventory, metadataResolver: resolvePolyhavenMetadata },
    { frozenLockfile: true }, sourcePins);
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(result.failures, []);
  assert.equal(result.metadataRequests.length, requests.length);
  for (const { url, body } of result.metadataRequests) {
    assert.equal(sha256(`${JSON.stringify(body, null, 2)}\n`), sourcePins[url], url);
  }
  const dependencies = result.groups.filter(g => g.id.startsWith('metadata-dependency:'));
  assert.ok(dependencies.length > 0);
  for (const group of dependencies) {
    assert.ok(sourcePins[group.candidates[0]], group.id);
  }
});

test('missing or modified metadata cannot add URLs to the frozen inventory', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'metadata-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'snapshot.json');
  const url = 'https://api.polyhaven.com/files/dining_chair_02';
  await writeFile(file, JSON.stringify({ schemaVersion: 1, bodies: {} }));
  await assert.rejects(readFrozenMetadata([{ url }], sourcePins, file), /Missing frozen metadata/);
  await writeFile(file, JSON.stringify({ schemaVersion: 1, bodies: { [url]: { url: 'https://example.com/changed.jpg' } } }));
  await assert.rejects(readFrozenMetadata([{ url }], sourcePins, file), /differs from source lock/);
  await assert.rejects(readFrozenMetadata([{ url }], {}), /differs from source lock/);
});

test('explicit inventories without a discovery provider keep their supplied metadata', async () => {
  const inventory = { groups: [], metadataRequests: [{ url: 'https://example.com/files/a', body: { name: 'a' } }] };
  assert.equal(await resolveMetadata(inventory, { frozenLockfile: true }, {}), inventory);
});
