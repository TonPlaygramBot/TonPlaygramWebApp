import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { generateGamePackManifests } from '../webapp/scripts/generate-game-pack-manifests.mjs';
import { copyPublicAssets } from '../webapp/scripts/copy-public-assets.mjs';

test('repeated public asset copies replace stale output and preserve emitted entries and source bytes', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'public-assets-'));
  const source = path.join(root, 'public');
  const output = path.join(root, 'dist');
  const relative = 'assets/external/provider/image.png';
  try {
    await mkdir(path.dirname(path.join(source, relative)), { recursive: true });
    await mkdir(path.dirname(path.join(output, relative)), { recursive: true });
    await writeFile(path.join(source, relative), 'first verified image');
    await writeFile(path.join(output, relative), 'stale build copy');
    await writeFile(path.join(source, 'index.html'), 'public template');
    await writeFile(path.join(output, 'index.html'), 'bundled application');
    await copyPublicAssets(source, output, ['index.html']);
    await copyPublicAssets(source, output, ['index.html']);
    assert.equal(await readFile(path.join(output, relative), 'utf8'), 'first verified image');
    assert.equal(await readFile(path.join(source, relative), 'utf8'), 'first verified image');
    await writeFile(path.join(source, 'replacement.tmp'), 'new verified image');
    await rename(path.join(source, 'replacement.tmp'), path.join(source, relative));
    await copyPublicAssets(source, output, ['index.html']);
    assert.equal(await readFile(path.join(output, relative), 'utf8'), 'new verified image');
    assert.equal(await readFile(path.join(source, relative), 'utf8'), 'new verified image');
    assert.equal(await readFile(path.join(output, 'index.html'), 'utf8'), 'bundled application');
  } finally { await rm(root, { recursive: true, force: true }); }
});


test('retired wall video originals remain on disk but are excluded from published assets', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'retired-wall-assets-'));
  const source = path.join(root, 'public');
  const output = path.join(root, 'dist');
  try {
    await mkdir(path.join(source, 'ProtestVideo'), { recursive: true });
    await writeFile(path.join(source, 'ProtestVideo', 'old.mp4'), 'saved original');
    await writeFile(path.join(source, 'index.html'), 'main app');
    await copyPublicAssets(source, output);
    assert.equal(await readFile(path.join(source, 'ProtestVideo', 'old.mp4'), 'utf8'), 'saved original');
    assert.equal(await readFile(path.join(output, 'index.html'), 'utf8'), 'main app');
    await assert.rejects(readFile(path.join(output, 'ProtestVideo', 'old.mp4')), { code: 'ENOENT' });
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('arena builds omit cached HDRIs, their aliases, metadata and previews without editing import files', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'arena-assets-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = path.join(root, 'public');
  const output = path.join(root, 'dist');
  const external = path.join(source, 'assets/external');
  const urlMap = {
    'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/mock_room_1k.hdr': '/assets/external/room.hdr',
    'https://api.polyhaven.com/files/mock_room': '/assets/external/meta',
    'https://cdn.polyhaven.com/asset_img/thumbs/mock_room.png?width=512': '/assets/vendor-originals/preview.png',
    'https://example.com/table.glb': '/assets/external/table.glb'
  };
  const assets = Object.entries(urlMap).map(([sourceUrl, url]) => ({ sourceUrl, url }));
  const data = JSON.stringify({ assets, groups: assets, urlMap, sourcePins: urlMap });
  for (const { url } of assets) {
    const file = path.join(source, url);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, 'asset');
  }
  await writeFile(path.join(source, 'local.exr'), 'environment');
  await writeFile(path.join(external, 'manifest.json'), data);
  await writeFile(path.join(external, 'url-map.json'), JSON.stringify(urlMap));
  await writeFile(path.join(external, 'url-map.js'), 'self.__TONPLAYGRAM_EXTERNAL_ASSETS__ = {};');
  await assert.rejects(copyPublicAssets(source, output), /runtime mappings differ/);
  await writeFile(path.join(external, 'url-map.js'), 'self.__TONPLAYGRAM_EXTERNAL_ASSETS__ = ' + JSON.stringify(urlMap) + ';');
  await copyPublicAssets(source, output);
  await copyPublicAssets(source, output);
  for (const file of ['local.exr', ...assets.slice(0, 3).map(entry => entry.url)]) {
    await assert.rejects(readFile(path.join(output, file)), { code: 'ENOENT' });
    assert.ok((await readFile(path.join(source, file))).length);
  }
  assert.equal(await readFile(path.join(external, 'manifest.json'), 'utf8'), data);
  const kept = assets.at(-1);
  const result = JSON.parse(await readFile(path.join(output, 'assets/external/manifest.json'), 'utf8'));
  assert.deepEqual(result.assets, [kept]);
  assert.deepEqual(result.groups, [kept]);
  assert.deepEqual(result.urlMap, { [kept.sourceUrl]: kept.url });
  assert.deepEqual(result.sourcePins, result.urlMap);
  assert.equal(await readFile(path.join(output, kept.url), 'utf8'), 'asset');
});

test('native packs keep models and skip HDR/EXR inputs from roots and explicit file lists', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'arena-native-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const outputDir = path.join(root, 'packs');
  await mkdir(path.join(root, 'court'));
  for (const file of ['court/table.glb', 'court/studio.hdr', 'sky.EXR']) {
    await writeFile(path.join(root, file), 'asset');
  }
  await generateGamePackManifests({
    publicDir: root,
    outputDir,
    definitions: [{ id: 'arena', roots: ['court'], files: ['sky.EXR'], runtimeMedia: true }]
  });
  const pack = JSON.parse(await readFile(path.join(outputDir, 'arena.json'), 'utf8'));
  assert.deepEqual(pack.assets.map(entry => entry.url), ['/court/table.glb']);
});
