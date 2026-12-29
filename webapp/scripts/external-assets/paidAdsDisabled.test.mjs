import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { collectStaticExternalAssets } from './source-inventory.mjs';

test('unconfigured paid ads have no external script or user-side reward path', async t => {
  const source = await readFile(new URL('../../src/components/PaidRewardedAdCard.jsx', import.meta.url), 'utf8');
  const dir = await mkdtemp(path.join(tmpdir(), 'paid-ads-disabled-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'src'));
  await writeFile(path.join(dir, 'src/PaidRewardedAdCard.jsx'), source);
  const assets = await collectStaticExternalAssets({ repoRoot: dir, sourceDir: path.join(dir, 'src'), publicDir: path.join(dir, 'public') });
  assert.deepEqual(assets, []);
  assert.doesNotMatch(source, /createElement|script\.src|fetch\(|show_\w+|api\/ads\/paid/);
  const router = await readFile(new URL('../../../bot/routes/ads.js', import.meta.url), 'utf8');
  assert.match(router, /paidMode: false/);
  assert.match(router, /'\/paid\/start'[^\n]+503/);
  assert.doesNotMatch(router, /router\.use\('\/paid'|paidAdConfig\(/);
});
