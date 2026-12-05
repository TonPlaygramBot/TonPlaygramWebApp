import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const file = new URL('../webapp/src/pages/Games/MurlanRoyaleArena.jsx', import.meta.url);

test('leaving the arena while lighting downloads prevents stale GPU work and retries', async () => {
  const source = await readFile(file, 'utf8');
  // Run the real browser-loader function with deferred texture callbacks, so the
  // test needs neither a GPU, network requests, nor a match.
  const start = source.indexOf('async function loadPolyHavenHdriEnvironment(');
  const end = source.indexOf('\nasync function loadTexture(', start);
  assert.ok(start >= 0 && end > start);
  const pending = [];
  let disposed = 0;
  let conversions = 0;
  class Loader {
    load(_url, onLoad) { pending.push(onLoad); }
  }
  class PMREMGenerator {
    compileEquirectangularShader() {}
    fromEquirectangular() { conversions++; return { texture: {} }; }
    dispose() {}
  }
  const load = new Function(
    'THREE', 'RGBELoader', 'EXRLoader', 'resolvePolyHavenHdriUrl', 'normalizeHdriResolutionId',
    source.slice(start, end) + '\nreturn loadPolyHavenHdriEnvironment;'
  )({ PMREMGenerator }, Loader, Loader, async () => 'https://example.invalid/studio.hdr', (x) => x);

  let current = true;
  const config = { assetId: 'studio', preferredResolutions: ['2k'] };
  const oldLoad = load({}, config, () => current);
  await Promise.resolve();
  assert.equal(pending.length, 1);
  current = false;
  pending.shift()({ dispose() { disposed++; } });
  assert.equal(await oldLoad, null);
  assert.equal(pending.length, 0);
  assert.equal(disposed, 1);
  assert.equal(conversions, 0);

  const currentLoad = load({}, config, () => true);
  await Promise.resolve();
  assert.equal(pending.length, 1);
  pending.shift()({});
  assert.equal((await currentLoad).envMap.name, 'studio-env');
  assert.equal(conversions, 1);
});

test('newer lighting stays in the current arena when an old request completes last', async () => {
  const source = await readFile(file, 'utf8');
  const start = source.indexOf('  const applyHdriEnvironment = useCallback(');
  const end = source.indexOf('\n\n  useEffect(', start);
  assert.ok(start >= 0 && end > start);
  const renderer = { toneMappingExposure: 1 };
  const threeStateRef = { current: { scene: {}, renderer } };
  const pending = [];
  const apply = new Function(
    'useCallback', 'threeStateRef', 'environmentLoadTokenRef', 'hdriVariantRef',
    'resolvedHdriResolution', 'activeHdriPolicy', 'buildHdriResolutionChain',
    'loadPolyHavenHdriEnvironment', 'disposeEnvironmentRef', 'envTextureRef',
    source.slice(start, end) + '\nreturn applyHdriEnvironment;'
  )(
    (callback) => callback,
    threeStateRef, { current: 0 }, { current: {} },
    '2k', {}, () => ['2k'],
    () => new Promise((resolve) => pending.push(resolve)),
    {}, {}
  );
  const slow = apply({ assetId: 'old' });
  const fast = apply({ assetId: 'new' });
  const newMap = {};
  pending[1]({ envMap: newMap });
  await fast;
  let disposals = 0;
  const oldMap = { dispose() { disposals++; } };
  pending[0]({ envMap: oldMap, backgroundMap: oldMap });
  await slow;
  assert.equal(threeStateRef.current.scene.environment, newMap);
  assert.equal(disposals, 1);
});
