import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const worker = readFileSync(new URL('../webapp/public/service-worker.js', import.meta.url), 'utf8');
const url = 'https://example.test/assets/tirana-streets/players/turi.glb';

async function fetchThroughWorker({ rejectWrite = false, networkFailure = false, cached } = {}) {
  const listeners = new Map();
  const asset = Uint8Array.of(0x67,0x6c,0x54,0x46);
  let writes = 0;
  const cache = {
    match: async () => cached,
    put: async () => {
      writes++;
      if (rejectWrite) throw new DOMException('Test cache quota', 'QuotaExceededError');
    },
  };
  vm.runInNewContext(worker, {
    self: {
      location: new URL(url),
      addEventListener: (name, listener) => listeners.set(name, listener),
    },
    importScripts() {},
    URL, Request, Response, Headers,
    caches: { open: async () => cache },
    fetch: async () => {
      if (networkFailure) throw new TypeError('Network unavailable');
      return new Response(asset, { headers: { 'Content-Type': 'model/gltf-binary' } });
    },
  });
  let result;
  listeners.get('fetch')({ request: new Request(url), respondWith: promise => { result = promise; } });
  const response = await result;
  return { response, writes, asset };
}

test('runtime cache: an uncached successful GLB survives a quota failure', async () => {
  const { response, writes, asset } = await fetchThroughWorker({ rejectWrite: true });
  assert.equal(writes, 1);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'model/gltf-binary');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), asset);
});

test('runtime cache: normal successful GLB requests remain cacheable', async () => {
  const { response, writes, asset } = await fetchThroughWorker();
  assert.equal(response.status, 200);
  assert.equal(writes, 1);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), asset);
});

test('runtime cache: network failures still use existing offline content or fail clearly', async () => {
  const offline = await fetchThroughWorker({ networkFailure: true, cached: new Response('existing') });
  assert.equal(await offline.response.text(), 'existing');
  assert.equal(offline.writes, 0);
  const noCache = await fetchThroughWorker({ networkFailure: true });
  assert.equal(noCache.response.type, 'error');
  assert.equal(noCache.writes, 0);
});
