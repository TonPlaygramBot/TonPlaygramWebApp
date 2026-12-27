import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { inspectLauncher, stageLauncher, verifyHostedMedia } from '../webapp/scripts/android-launcher.mjs';
import { fetchLauncher } from '../webapp/scripts/fetch-launcher.mjs';
import { generateBuiltAppPack } from '../webapp/scripts/generate-app-pack-manifest.mjs';
import { androidLauncher } from '../webapp/src/config/androidLauncher.js';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const release = 'https://downloads.example.org/launcher-v3.apk';
const temp = async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'launcher-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
};

test('launcher links require a public HTTPS APK and a complete SHA-256 digest', () => {
  const hash = sha('test');
  assert.deepEqual(androidLauncher(release, hash.toUpperCase()), { href: release, sha256: hash });
  for (const url of [undefined, 'http://site.test/file.apk', 'javascript:pay.apk', 'https://user:pw@site.test/a.apk',
    'https://site.test/file.apk?token=s', 'https://site.test/file.apk#anchor', 'https://site.test/file.aab']) {
    assert.equal(androidLauncher(url, hash), null);
  }
  for (const digest of ['', undefined, hash.slice(1), 'q'.repeat(64)]) assert.equal(androidLauncher(release, digest), null);
});

test('stage only listed media for network access and keep launch files bundled', async t => {
  const root = await temp(t);
  const dist = path.join(root, 'dist');
  const assets = path.join(root, 'assets');
  const stage = path.join(assets, 'public');
  const entries = {
    'assets/external/tiles/road sign.jpg': 'image',
    'assets/external/vehicles/taxi.glb': 'model',
    'assets/external/library.mjs': 'export const x = 1;',
    'assets/external/url-map.js': 'self.__TONPLAYGRAM_EXTERNAL_ASSETS__={};',
    'assets/tirana-streets/characters/level one/turi.gltf': 'x'.repeat(128 * 1024),
    'assets/tirana-streets/characters/portrait.png': 'small',
    'assets/tirana-streets/players/turi-b-hija-c99d2b79.glb': 'h'.repeat(128 * 1024),
    'assets/tirana-streets/street-furniture.glb': 'f'.repeat(128 * 1024),
    'assets/tirana-streets/map.json': 'x'.repeat(128 * 1024),
    'assets/kart-royale/cars/blue.glb': 'y'.repeat(128 * 1024),
    'assets/icons/app.jpg': 'app icon',
    'assets/runtime.js': 'export {};',
    'index.html': '<script type="module" src="/assets/runtime.js"></script>',
    'version.json': JSON.stringify({ build: 'fixture' }),
    'pwa/game-packs/index.json': JSON.stringify({ packs: [] }),
    'tonplaygram-launcher.apk': 'old APK'
  };
  for (const [file, contents] of Object.entries(entries)) {
    const target = path.join(dist, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, contents);
  }
  const { manifest } = await generateBuiltAppPack(dist);
  assert.ok(!manifest.assets.some(asset => asset.url.endsWith('.apk')));
  // The pack generator updates the catalog before launcher staging begins.
  entries['pwa/game-packs/index.json'] = await readFile(path.join(dist, 'pwa/game-packs/index.json'), 'utf8');
  assert.equal(await stageLauncher(dist, stage), 4);
  assert.deepEqual(inspectLauncher(manifest), {
    bundledBytes: manifest.totalBytes - 10 - 256 * 1024,
    externalBytes: 10, gameMediaBytes: 256 * 1024, streamedFiles: 4
  });
  for (const file of Object.keys(entries)) {
    const read = dir => readFile(path.join(dir, file), 'utf8');
    assert.equal(await read(dist), entries[file]);
    if (/road sign.jpg|taxi.glb|launcher.apk|blue.glb|turi.gltf/.test(file)) await assert.rejects(read(stage), { code: 'ENOENT' });
    else assert.equal(await read(stage), entries[file]);
  }
  const paths = await readFile(path.join(stage, 'pwa/game-packs/android-media.txt'), 'utf8');
  assert.deepEqual(paths.trim().split('\n'), [
    '/assets/external/tiles/road sign.jpg', '/assets/external/vehicles/taxi.glb',
    '/assets/kart-royale/cars/blue.glb', '/assets/tirana-streets/characters/level one/turi.gltf'
  ]);
  const server = { hostname: 'app.example.org', androidScheme: 'https' };
  await writeFile(path.join(assets, 'capacitor.config.json'), JSON.stringify({ server }));
  const request = async (url, options) => {
    assert.equal(url, 'https://app.example.org/pwa/game-packs/tonplaygram-app.json');
    assert.equal(options.redirect, 'error');
    return Response.json(manifest);
  };
  assert.equal(await verifyHostedMedia(assets, request), 4);
  const stagedRuntime = path.join(stage, 'assets/runtime.js');
  await writeFile(stagedRuntime, 'export { };'.slice(0, entries['assets/runtime.js'].length));
  await assert.rejects(verifyHostedMedia(assets, () => assert.fail('host should not be called')),
    /SHA-256 mismatch.*runtime/);
  await writeFile(stagedRuntime, entries['assets/runtime.js']);

  const gameModel = manifest.assets.find(asset => asset.url.endsWith('turi.gltf'));
  gameModel.size++;
  await assert.rejects(verifyHostedMedia(assets, request), /missing or changed/);
  gameModel.size--;
  manifest.assets.find(asset => asset.url.endsWith('.glb')).sha256 = sha('changed');
  await assert.rejects(verifyHostedMedia(assets, request), /missing or changed/);
  await assert.rejects(verifyHostedMedia(assets, async () => new Response('', { status: 404 })), /unavailable/);
  await writeFile(path.join(stage, 'pwa/game-packs/android-media.txt'), '/assets/external/url-map.js');
  await assert.rejects(verifyHostedMedia(assets, request), /media list differs/);
});

test('launcher staging rejects same-size retained drift or missing shell bytes before copying', async t => {
  const root = await temp(t);
  const dist = path.join(root, 'dist');
  const staged = path.join(root, 'staged');
  const files = {
    'index.html': '<script type="module" src="/assets/runtime.js"></script>',
    'assets/runtime.js': 'export const a = 1;',
    'assets/external/road.jpg': 'image',
    'version.json': JSON.stringify({ build: 'fixture' }),
    'pwa/game-packs/index.json': JSON.stringify({ packs: [] })
  };
  for (const [name, bytes] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dist, name)), { recursive: true });
    await writeFile(path.join(dist, name), bytes);
  }
  await generateBuiltAppPack(dist);
  await writeFile(path.join(dist, 'assets/runtime.js'), 'export const a = 2;');
  await assert.rejects(stageLauncher(dist, staged), /SHA-256 mismatch.*runtime/);
  await assert.rejects(readFile(path.join(staged, 'index.html')), { code: 'ENOENT' });
  await writeFile(path.join(dist, 'assets/runtime.js'), files['assets/runtime.js']);
  await rm(path.join(dist, 'index.html'));
  await assert.rejects(stageLauncher(dist, staged), /missing or wrong size.*index/);
  await assert.rejects(readFile(path.join(staged, 'index.html')), { code: 'ENOENT' });
});

test('launcher rejects malformed game paths, duplicate entries and third-party source URLs', () => {
  const external = '/assets/external/level/road.jpg';
  const game = '/assets/pool-royale/boards/texture.webp';
  const asset = (url, sourceUrl = url) => ({ url, sourceUrl, size: 128 * 1024, sha256: sha('fixture') });
  const inspect = (...assets) => inspectLauncher({ id: 'tonplaygram-app', assets });
  assert.throws(() => inspect(asset(game)), /No external media/);
  assert.throws(() => inspect(asset(external), asset(game), asset(game)), /Invalid Android media/);
  assert.throws(() => inspect(asset(external), asset(game, 'https://elsewhere.test/car.glb')), /Invalid Android media/);
  for (const part of ['%2F', '../', '%0A', '%3F', '%5C', '%23']) {
    assert.throws(() => inspect(asset(external), asset(game.replace('boards', part))), /Invalid Android media/);
  }
  for (const url of ['/assets/icons/large.png', '/assets/pool-royale-extra/x.glb', '/assets/tirana-streets/map.js']) {
    assert.equal(inspect(asset(external), asset(url)).streamedFiles, 1);
  }
});

test('launcher download streams into place only after verification and preserves the previous version on failure', async t => {
  const root = await temp(t);
  const apk = Buffer.from([0x50, 0x4b, 3, 4, 5, 6]);
  const run = (payload, expectedHash, url = release) => fetchLauncher({
    root,
    env: { LAUNCHER_URL: release, LAUNCHER_SHA256: expectedHash },
    fetchImpl: async () => ({
      status: 200, url, body: [payload.subarray(0, 1), payload.subarray(1)]
    })
  });
  const target = await run(apk, sha(apk));
  await assert.rejects(run(apk, sha('bad')), /mismatch/);
  const html = Buffer.from('<body>404</body>');
  await assert.rejects(run(html, sha(html)), /archive/);
  await assert.rejects(run(apk, sha(apk), 'http://insecure.test/file.apk'), /download failed/);
  assert.deepEqual(await readFile(target), apk);
  assert.deepEqual(await readdir(root), ['public']);
});

test('offline staging cannot reintroduce retired environments or wall fixtures', async t => {
  const dir = await temp(t);
  const catalog = path.join(dir, 'dist/pwa/game-packs');
  const stage = path.join(dir, 'staged');
  await mkdir(catalog, { recursive: true });
  const url = '/assets/external/road.jpg';
  const asset = { url, sourceUrl: url, size: 5, sha256: sha('image') };
  for (const retired of ['/ProtestVideo/library.json', '/assets/vendor/sky.exr', '/assets/gallery/hall.HDR']) {
    await writeFile(path.join(catalog, 'tonplaygram-app.json'), JSON.stringify({
      id: 'tonplaygram-app', assets: [asset, { url: retired }]
    }));
    await assert.rejects(stageLauncher(path.join(dir, 'dist'), stage), /Retired assets/);
    await assert.rejects(readFile(path.join(stage, 'pwa/game-packs/android-media.txt')), { code: 'ENOENT' });
  }
});
