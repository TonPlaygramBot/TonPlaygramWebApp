import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {vendorInventory,verifyManifest} from './downloader.mjs';
import {readPinnedThumbnail} from './pinnedThumbnails.mjs';
const BASE='https://cdn.polyhaven.com/asset_img/thumbs/';
const PIN=JSON.parse(await readFile(new URL('./source-lock.json',import.meta.url))).sourcePins;
const names=(await readdir(new URL('./pinned-thumbnails/',import.meta.url))).filter(p=>p.endsWith('.png'));
const urls=names.map(n=>BASE+n+'?width=256&height=256');
test('clean frozen import and manifest verification accept all nineteen previously released images without contacting upstream',async()=>{
 assert.equal(urls.length,19);
 const dir=await mkdtemp(join(tmpdir(),'pinned-preview-'));
 const inventory={groups:urls.map((url,i)=>({id:String(i),candidates:[url]}))};
 try{
  const opts={outputDir:dir,sourcePins:PIN,frozenLockfile:true,minFreeBytes:0,retries:0,fetchImpl:()=>{throw Error('Unexpected network access');}};
  const result=await vendorInventory(inventory,opts);
  assert.equal(result.complete,true,JSON.stringify(result.failures));assert.equal(result.assets.length,19);
  for(const a of result.assets)assert.equal(a.sha256,PIN[a.sourceUrl]);
  const verified=await verifyManifest(dir,{inventory,sourcePins:PIN});assert.equal(verified.ok,true,JSON.stringify(verified));
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('rejects changed backup bytes and does not intercept other URLs, sizes, or unfrozen pins',async()=>{
 const url=urls[0], read=async()=>Buffer.from('tampered');
 await assert.rejects(readPinnedThumbnail(url,PIN[url],read),/differs from frozen source pin/);
 assert.equal(await readPinnedThumbnail(url,null,read),undefined);
 assert.equal(await readPinnedThumbnail(url.replace('256','512'),PIN[url],read),undefined);
 assert.equal(await readPinnedThumbnail(url.replace('cdn.polyhaven.com','example.test'),PIN[url],read),undefined);
});
