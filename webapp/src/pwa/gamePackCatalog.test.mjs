import test from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_GAME_PACK_CATALOG, resolveGamePackAssets } from './gamePackCatalog.js';

const fixture = (assets = []) => {
  const calls = [];
  return { calls, fetchImpl: async (request) => {
    calls.push(request.url);
    return new Response(JSON.stringify(assets), { headers: { 'content-type': 'application/json' } });
  } };
};

test('exact-file shared fallback packs never fetch a global inventory', async () => {
  const mock = fixture(['/assets/another-game/huge.glb']);
  for (const id of ['shared-player-character', 'shared-chess-tokens']) {
    const manifest = FALLBACK_GAME_PACK_CATALOG.packs.find(pack => pack.id === id).fallbackManifest;
    assert.deepEqual((await resolveGamePackAssets(manifest, mock)).map(asset => asset.url),
      [...manifest.assets].sort((left, right) => left.localeCompare(right)));
  }
  assert.deepEqual(mock.calls, []);
});

test('legacy, missing, malformed and root-wide include scopes fail closed', async () => {
  const mock = fixture(['/assets/another-game/huge.glb']);
  const assetSources = [[], undefined, ['/'], [null, 17, '/assets/pool', '//example/','/assets/../']].map(
    includePrefixes => ({ url: '/pwa/offline-assets.json', includePrefixes }));
  const assets = await resolveGamePackAssets({ assets: ['/explicit.glb'], assetSources }, mock);
  assert.deepEqual(assets.map(asset => asset.url), ['/explicit.glb']);
  assert.deepEqual(mock.calls, []);
});

test('scoped fallbacks retain only matching title roots, minus explicit exclusions', async () => {
  const mock = fixture(['/assets/pool/model.glb', '/assets/pool/skip/model.glb', '/assets/pool/unused.glb',
    '/assets/pool-elsewhere/model.glb', '/assets/another-game/huge.glb']);
  const assets = await resolveGamePackAssets({
    assets: ['/pool-helper.js'],
    assetSources: [{ url: '/pwa/offline-assets.json', includePrefixes: ['/assets/pool/'],
      excludePrefixes: ['/assets/pool/skip/'], excludeFiles: ['/assets/pool/unused.glb'] }]
  }, mock);
  assert.deepEqual(assets.map(asset => asset.url), ['/assets/pool/model.glb', '/pool-helper.js']);
  assert.equal(mock.calls.length, 1);
});

test('actual table tennis fallback protects explicit exclusions', async () => {
  const mock = fixture(['/assets/table-tennis/racket.glb', '/assets/table-tennis/athlete-male.glb',
    '/assets/table-tennis/chess-human.glb', '/assets/unrelated/race.glb']);
  const manifest = FALLBACK_GAME_PACK_CATALOG.packs.find(pack => pack.id === 'table-tennis-royal').fallbackManifest;
  assert.deepEqual((await resolveGamePackAssets(manifest, mock)).map(asset => asset.url), ['/assets/table-tennis/racket.glb']);
  assert.equal(mock.calls.length, 2);
});
