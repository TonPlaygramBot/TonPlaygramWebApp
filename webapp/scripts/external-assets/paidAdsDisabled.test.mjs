import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { collectStaticExternalAssets, collectBuiltExternalAssetInventory } from './source-inventory.mjs';

test('only the dashboard-issued runtime script is exempt; frozen asset discovery remains strict', async t => {
  const source = await readFile(new URL('../../src/components/PaidRewardedAdCard.jsx', import.meta.url), 'utf8');
  assert.match(source, /https:\/\/libtl\.com\/sdk\.js/);
  assert.doesNotMatch(source, /yoszi|data-auto|type:\s*['"](?:pop|inApp)/);
  assert.match(source, /!adult\|\|!consent\|\|!status\?\.enabled/);
  assert.match(source, /api\/ads\/paid\/start/);
  assert.match(source, /await loadRewardedSdk\(ticket\.zoneId,ticket\.sdkUrl\)/);
  const dir=await mkdtemp(path.join(tmpdir(),'paid-ads-policy-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(path.join(dir,'src'));
  await mkdir(path.join(dir,'dist'));
  const fixtures=source+'\nconst other = "https://libtl.com/other.js"; const image = "https://libtl.com/image.png"; const changed = "https://libtl.com/sdk.js?different=1";\n';
  await writeFile(path.join(dir,'src/Ad.jsx'),fixtures);
  await writeFile(path.join(dir,'dist/Ad.js'),fixtures);
  const opts={repoRoot:dir,sourceDir:path.join(dir,'src'),publicDir:path.join(dir,'public'),distDir:path.join(dir,'dist')};
  const expected=['https://libtl.com/image.png','https://libtl.com/other.js','https://libtl.com/sdk.js?different=1'].sort();
  for(const entries of [await collectStaticExternalAssets(opts),(await collectBuiltExternalAssetInventory(opts)).assets]){
    assert.deepEqual(entries.map(x=>x.url).sort(),expected);
  }
});
