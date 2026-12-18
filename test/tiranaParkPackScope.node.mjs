import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, cp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { generateBuiltGamePacks } from '../webapp/scripts/generate-game-pack-manifests.mjs';
import { generateBuiltAppPack } from '../webapp/scripts/generate-app-pack-manifest.mjs';
import { pruneNativeGamePacks } from '../webapp/scripts/prune-native-game-packs.mjs';

test('Tirana 27 lawn maps stay in Home and native delivery, not the selected Racing pack', async t => {
  const dir=await mkdtemp(join(tmpdir(),'city-pack-'));
  const cdnBefore=process.env.GAME_PACK_CDN_BASE_URL;
  t.after(async ()=>{
    if(cdnBefore===undefined) delete process.env.GAME_PACK_CDN_BASE_URL;
    else process.env.GAME_PACK_CDN_BASE_URL=cdnBefore;
    await rm(dir,{recursive:true,force:true});
  });
  const maps=['diff','nor_gl','rough'].map(c=>'assets/tirana-streets/materials/leafy-grass-'+c+'.webp');
  await mkdir(join(dir,'assets'),{recursive:true});
  await writeFile(join(dir,'assets/main.js'),'export{}');
  await writeFile(join(dir,'index.html'),'<script type="module" src="/assets/main.js"></script>');
  await writeFile(join(dir,'version.json'),'{"build":"city-pack-fixture"}');
  for (const file of [...maps,'assets/tirana-streets/materials/grass_path_2-diff.jpg','assets/tirana-streets/example.glb']) {
    await mkdir(dirname(join(dir,file)),{recursive:true});
    if(maps.includes(file)) await cp(fileURLToPath(new URL('../webapp/public/'+file,import.meta.url)),join(dir,file));
    else await writeFile(join(dir,file),'other fixture asset');
  }
  process.env.GAME_PACK_CDN_BASE_URL='https://cdn.example.invalid';
  const built=await generateBuiltGamePacks(dir);
  const lookup=new Map(built.packs.map(p=>[p.id,p]));
  const seen=new Map();
  async function readTree(id){
    if(seen.has(id))return;
    const p=lookup.get(id);
    assert(p);
    const manifest=JSON.parse(await readFile(join(dir,p.manifestUrl)));
    seen.set(id,manifest);
    for(const dep of manifest.dependencies)await readTree(dep);
  }
  await readTree('racing-royal');
  const race=new Map([...seen.values()].flatMap(m=>m.assets.map(a=>[a.url,a])));
  const racingMatches=maps.map(file=>race.get('/'+file)).filter(Boolean);
  const {manifest:home}=await generateBuiltAppPack(dir);
  const summary=await pruneNativeGamePacks({distDir:dir});
  for(const file of maps){
    const bytes=await readFile(join(dir,file)); const entry=home.assets.find(a=>a.url==='/'+file);
    assert.equal(entry.size,bytes.length);
    assert.equal(entry.sha256,createHash('sha256').update(bytes).digest('hex'));
    assert.equal(entry.nativeRemovable,false);
  }
  assert(race.has('/assets/tirana-streets/materials/grass_path_2-diff.jpg'));
  assert.equal(racingMatches.length,0);
  const homeMatches=home.assets.filter(a=>maps.includes(a.url.slice(1)));
  assert.equal(homeMatches.length,3);
  assert.equal(summary.removedFiles,1);
});
