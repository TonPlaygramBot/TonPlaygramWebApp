import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { stageLauncher } from '../webapp/scripts/android-launcher.mjs';
import { generateBuiltAppPack } from '../webapp/scripts/generate-app-pack-manifest.mjs';
import { restoreIosMedia } from '../webapp/scripts/restore-ios-media.mjs';

test('iOS test kit restores only hash-matched media before sync, resumes and rejects corrupt code', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'ios-kit-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dist = path.join(root, 'dist'), kit = path.join(root, 'kit');
  const model = 'assets/external/city/block 1.glb';
  for (const [file, data] of Object.entries({
    [model]: 'model',
    'index.html': '<script type="module" src="/assets/app.js"></script>',
    'assets/app.js': 'export {};',
    'version.json': '{"build":"fixture"}',
    'pwa/game-packs/index.json': '{"packs":[]}'
  })) {
    await mkdir(path.dirname(path.join(dist, file)), { recursive: true });
    await writeFile(path.join(dist, file), data);
  }
  const { manifest } = await generateBuiltAppPack(dist);
  assert.equal(await stageLauncher(dist, kit), 1);
  for (const body of ['other', 'oversized']) {
    await assert.rejects(restoreIosMedia(kit, async () => new Response(body)), /checksum mismatch|too large/);
    assert.deepEqual(await readdir(path.dirname(path.join(kit, model))), []);
  }
  const count = await restoreIosMedia(kit, async (url, options) => {
    assert.equal(url, 'https://tonplaygram-bot.onrender.com/assets/external/city/block%201.glb');
    assert.equal(options.redirect, 'error');
    return new Response('model');
  });
  assert.equal(count, manifest.assetCount);
  assert.equal(await readFile(path.join(kit, model), 'utf8'), 'model');
  const offline = () => assert.fail('Unexpected download');
  assert.equal(await restoreIosMedia(kit, offline), count);
  await writeFile(path.join(kit, 'assets/app.js'), 'corrupt');
  await assert.rejects(restoreIosMedia(kit, offline), /Damaged local bundle/);
  await writeFile(path.join(kit, 'pwa/game-packs/android-media.txt'), '/assets/app.js\n');
  await assert.rejects(restoreIosMedia(kit, offline), /Invalid media/);
});
