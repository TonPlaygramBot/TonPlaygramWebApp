import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {readPinnedThumbnail} from './pinnedThumbnails.mjs';
import {readPinnedModule} from './pinnedModules.mjs';

const lock=JSON.parse(await readFile(new URL('./source-lock.json',import.meta.url))).sourcePins;
const origin='https://cdn.polyhaven.com/asset_img/thumbs/';
const names=['abandoned_garage','blocky_photo_studio','church_meeting_room','cyclorama_hard_light',
 'dancing_hall','mirrored_hall','neon_photostudio','newman_lobby','piazza_san_marco','rotes_rathaus',
 'sepulchral_chapel_rotunda','squash_court','st_peters_square_night','vestibule','warm_bar','wooden_table_02'];
const moduleSource='https://esm.sh/three@0.159.0/examples/jsm/loaders/GLTFLoader.js';
const sourceFor=n=>origin+n+'.png?width=256&height=256';
test('all 16 restored public thumbnails match their existing frozen hashes',async()=>{
 for(const name of names){
  const source=sourceFor(name),hash=lock[source];
  assert.match(hash,/^[a-f0-9]{64}$/);
  const asset=await readPinnedThumbnail(source,hash);
  assert.equal(asset.sourceSha256,hash);
  assert.deepEqual([...asset.bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(asset.resolvedUrl,source);
 }
});
test('the original wrapper matches the reviewed lock and retains exact upstream import paths for mirroring',async()=>{
 const hash=lock[moduleSource];
 assert.match(hash,/^[a-f0-9]{64}$/);
 const asset=await readPinnedModule(moduleSource,hash);
 assert.equal(asset.sourceSha256,hash);
 assert.equal(asset.resolvedUrl,moduleSource);
 assert.match(asset.bytes.toString(),/from "\/three@0\.159\.0\/es2022\/examples\/jsm\/loaders\/GLTFLoader\.mjs"/);
});
test('corrupt bytes are rejected and noncanonical source URLs cannot use the local snapshots',async()=>{
 const img=sourceFor('abandoned_garage');
 const corrupt=async()=>Buffer.from('incorrect bytes');
 await assert.rejects(()=>readPinnedThumbnail(img,lock[img],corrupt),/differs from frozen source pin/);
 await assert.rejects(()=>readPinnedModule(moduleSource,lock[moduleSource],corrupt),/differs from frozen source pin/);
 const shouldNotRead=()=>assert.fail('unexpected filesystem access');
 assert.equal(await readPinnedThumbnail(img+'&format=webp',lock[img],shouldNotRead),undefined);
 assert.equal(await readPinnedModule(moduleSource+'?target=other',lock[moduleSource],shouldNotRead),undefined);
 assert.equal(await readPinnedModule(moduleSource,undefined,shouldNotRead),undefined);
});

// The 31 December Render failure affected this wrapper's bytes, not its
// already-pinned dependency graph. Do not accept new variants implicitly.
test('OrbitControls recovery uses the reviewed frozen wrapper and transitive dependency URLs',async()=>{
 const source='https://esm.sh/three@0.159.0/examples/jsm/controls/OrbitControls.js';
 const asset=await readPinnedModule(source,lock[source]);
 assert.equal(asset.sourceSha256,lock[source]);
 assert.equal(asset.resolvedUrl,source);
 const {findDependencies,rewriteDependencies}=await import('./downloader.mjs');
 const dependencies=findDependencies(asset.bytes,source,asset.contentType,asset.resolvedUrl);
 const targets=[
  'https://esm.sh/three@0.159.0/es2022/three.mjs',
  'https://esm.sh/three@0.159.0/es2022/examples/jsm/controls/OrbitControls.mjs'
 ];
 assert.deepEqual(dependencies.map(d=>d.url).sort(),[...targets].sort());
 for(const target of targets)assert.match(lock[target],/^[a-f0-9]{64}$/);
 const urlMap=Object.fromEntries(targets.map((target,i)=>[target,'/assets/external/test-'+i+'.mjs']));
 const rewritten=rewriteDependencies(asset.bytes,source,asset.contentType,urlMap,dependencies).toString();
 assert.match(rewritten,/import "\/assets\/external\/test-0\.mjs"/);
 assert.match(rewritten,/export \* from "\/assets\/external\/test-1\.mjs"/);
 await assert.rejects(()=>readPinnedModule(source,lock[source],async()=>Buffer.from('corrupt')),/differs from frozen source pin/);
 assert.equal(await readPinnedModule(source+'?target=es2022',lock[source],()=>assert.fail('unexpected read')),undefined);
});
