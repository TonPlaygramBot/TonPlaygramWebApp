import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import games from '../webapp/src/config/gamesCatalog.js';
import {GAME_PACK_DEFINITIONS,generateBuiltGamePacks,generateGamePackManifests} from '../webapp/scripts/generate-game-pack-manifests.mjs';
import {FALLBACK_GAME_PACK_CATALOG,GAME_PACK_COMPLETE_PATH,loadGamePackCatalog} from '../webapp/src/pwa/gamePackCatalog.js';
import {installGamePack,cancelGamePackInstall,removeGamePack,getGamePackStatus,getGamePackInstallations,reconcileGamePackInstallations,GAME_PACK_CHANGE_EVENT} from '../webapp/src/pwa/gamePackManager.js';
import {installGamePackFetchInterceptor,matchGamePackCache} from '../webapp/src/pwa/gamePackFetchInterceptor.js';

const origin='https://games.example';
class MemoryCache {
  entries=new Map();
  key(request){return new URL(typeof request==='string'?request:request.url,origin).href;}
  async match(request){return this.entries.get(this.key(request))?.clone();}
  async put(request,response){const bytes=await response.arrayBuffer();this.entries.set(this.key(request),new Response(bytes,{status:response.status,headers:response.headers}));}
  async delete(request){return this.entries.delete(this.key(request));}
  async keys(){return [...this.entries.keys()].map(url=>new Request(url));}
}
class MemoryStorage {
  entries=new Map();
  async open(name){if(!this.entries.has(name))this.entries.set(name,new MemoryCache());return this.entries.get(name);}
  async keys(){return [...this.entries.keys()];}
  async delete(name){return this.entries.delete(name);}
  async match(request){for(const c of this.entries.values()){const r=await c.match(request);if(r)return r;}}
}
let routeFetch,events,storage;
function setup(){
  events=new EventTarget();storage=new Map();globalThis.caches=new MemoryStorage();
  globalThis.window={location:{origin,href:origin+'/games'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},dispatchEvent:e=>events.dispatchEvent(e),addEventListener:(...args)=>events.addEventListener(...args),removeEventListener:(...args)=>events.removeEventListener(...args),fetch:(...args)=>routeFetch(...args)};
  globalThis.fetch=(...args)=>routeFetch(...args);
}
const asset=(url,body)=>({url,sourceUrl:url,size:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex')});
const pack=(id,version='v1',dependencies=[])=>({id,title:id,version,dependencies,manifestUrl:`/${id}.json`});
function serve(packs,bodies){
  routeFetch=async input=>{
    const url=new URL(typeof input==='string'?input:input.url,origin).pathname;
    if(url.endsWith('.json')){const p=packs.find(p=>p.manifestUrl===url);return Response.json({...p,assets:Object.entries(bodies[p.id]).map(([url,b])=>asset(url,b))});}
    for(const files of Object.values(bodies))if(url in files)return new Response(files[url]);
    return new Response('missing',{status:404});
  };
}
test('every downloadable slug appears exactly once in both catalogs and local Tirana stays unpackaged',()=>{
  assert.deepEqual(games.filter(game=>game.offlinePack===false).map(game=>game.slug),['tiranastreets']);
  for(const game of games){
    const generated=GAME_PACK_DEFINITIONS.filter(p=>p.gameSlugs.includes(game.slug));
    const fallback=FALLBACK_GAME_PACK_CATALOG.packs.filter(p=>p.gameSlugs.includes(game.slug));
    assert.equal(generated.length,game.offlinePack===false?0:1,game.slug);
    assert.deepEqual(fallback.map(p=>p.id),generated.map(p=>p.id),game.slug);
  }
  assert.equal(new Set(GAME_PACK_DEFINITIONS.map(p=>p.id)).size,GAME_PACK_DEFINITIONS.length);
});
test('all download observers see installed after the active flag clears',async()=>{
  setup();const p=pack('demo');serve([p],{demo:{'/demo.glb':'valid-model'}});
  const statuses=[];events.addEventListener(GAME_PACK_CHANGE_EVENT,()=>statuses.push(getGamePackStatus(p)));
  await installGamePack(p.id,{catalog:{packs:[p]}});
  assert.equal(statuses.at(-1),'installed');assert.ok(statuses.includes('downloading'));
  assert.equal(await (await matchGamePackCache(new Request(origin+'/demo.glb'))).text(),'valid-model');
});
test('rejects an HTML fallback instead of installing it as a game asset',async()=>{
  setup();const p=pack('demo');routeFetch=async input=>(typeof input==='string'?input:input.url).endsWith('.json')?Response.json({...p,assets:[{url:'/missing.glb',size:0}]}):new Response('<html>fallback</html>',{headers:{'content-type':'text/html'}});
  await assert.rejects(installGamePack(p.id,{catalog:{packs:[p]}}),/page instead/);
  assert.equal(getGamePackStatus(p),'partial');assert.equal(await matchGamePackCache(new Request(origin+'/missing.glb')),null);
});
test('a failed worker settles before Resume and valid downloaded files are reused',async()=>{
  setup();const p=pack('demo');const files={'/first.glb':'first','/second.glb':'second','/slow.glb':'slow'};serve([p],{demo:files});const native=routeFetch;
  const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
  const firstCommitted=deferred(),slowStarted=deferred(),slowAborted=deferred(),releaseSlow=deferred();
  const open=caches.open.bind(caches),observed=new WeakSet();
  caches.open=async name=>{
    const cache=await open(name);
    if(!observed.has(cache)){
      observed.add(cache);const put=cache.put.bind(cache);
      cache.put=async(request,response)=>{await put(request,response);if(cache.key(request)===origin+'/first.glb')firstCommitted.resolve();};
    }
    return cache;
  };
  let failures=0,firstFetches=0,slowFetches=0,slowSettled=false,installSettled=false;
  routeFetch=async(input,init)=>{
    if(String(input).endsWith('/first.glb'))firstFetches++;
    if(String(input).endsWith('/second.glb')&&failures++===0){
      // Fail only after a verified file is durable and another worker is active.
      await Promise.all([firstCommitted.promise,slowStarted.promise]);
      return new Response('down',{status:503});
    }
    if(String(input).endsWith('/slow.glb')&&slowFetches++===0){
      try{
        await new Promise((resolve,reject)=>{
          init.signal.addEventListener('abort',()=>{slowAborted.resolve();reject(new DOMException('cancelled','AbortError'));},{once:true});
          slowStarted.resolve();
        });
      }finally{
        await releaseSlow.promise;
        slowSettled=true;
      }
    }
    return native(input,init);
  };
  const pending=installGamePack(p.id,{catalog:{packs:[p]},concurrency:3}).finally(()=>{installSettled=true;});
  const rejected=assert.rejects(pending,/503/);
  await slowAborted.promise;
  // Let all queued continuations run while worker cleanup remains blocked.
  await new Promise(setImmediate);
  try{assert.equal(installSettled,false);}finally{releaseSlow.resolve();}
  await rejected;assert.equal(slowSettled,true);
  await installGamePack(p.id,{catalog:{packs:[p]}});assert.equal(getGamePackStatus(p),'installed');assert.equal(firstFetches,1);
});
test('dependency errors settle the parent and pre-aborted downloads never fetch',async()=>{
  setup();const p=pack('parent','v1',['child']),child=pack('child');serve([p,child],{parent:{'/parent.glb':'p'},child:{'/child.glb':'c'}});const native=routeFetch;
  routeFetch=async(input,init)=>String(input).endsWith('/child.glb')?new Response('fail',{status:503}):native(input,init);
  await assert.rejects(installGamePack('parent',{catalog:{packs:[p,child]}}));assert.equal(getGamePackStatus(p),'partial');assert.match(getGamePackInstallations().parent.lastError,/503/);
  let calls=0;routeFetch=()=>{calls++;throw Error('unexpected');};const abort=new AbortController();abort.abort();await assert.rejects(installGamePack('cancelled',{catalog:{packs:[pack('cancelled')]},signal:abort.signal}),{name:'AbortError'});assert.equal(calls,0);
});
test('failed updates preserve the working version and partially evicted caches require resume',async()=>{
  setup();const old=pack('demo');serve([old],{demo:{'/demo.glb':'old'}});await installGamePack('demo',{catalog:{packs:[old]}});
  const next=pack('demo','v2');serve([next],{demo:{'/demo.glb':'new'}});const native=routeFetch;
  routeFetch=async(input,init)=>String(input).endsWith('/demo.glb')?new Response('fail',{status:503}):native(input,init);
  await assert.rejects(installGamePack('demo',{catalog:{packs:[next]}}));assert.equal(getGamePackStatus(next),'update-available');assert.equal(await (await matchGamePackCache(new Request(origin+'/demo.glb'))).text(),'old');
  const cache=await caches.open(getGamePackInstallations().demo.cacheName);await cache.delete(origin+'/demo.glb');await reconcileGamePackInstallations();assert.equal(getGamePackStatus(next),'partial');assert.equal(await cache.match(origin+GAME_PACK_COMPLETE_PATH),undefined);
});
test('removal waits for an active download and cannot resurrect its cache',async()=>{
  setup();const p=pack('demo');serve([p],{demo:{'/demo.glb':'model'}});const native=routeFetch;let started;const ready=new Promise(r=>started=r);
  routeFetch=async(input,init)=>{if(String(input).endsWith('.glb')){started();await new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(new DOMException('cancelled','AbortError')),{once:true}));}return native(input,init);};
  const pending=installGamePack('demo',{catalog:{packs:[p]}});const rejected=assert.rejects(pending,{name:'AbortError'});await ready;await removeGamePack('demo',{catalog:{packs:[p]}});await rejected;
  assert.equal(getGamePackInstallations().demo,undefined);assert.equal((await caches.keys()).some(k=>k.startsWith('tonplaygram-pack-demo-')),false);
});
test('page and worker interceptors respect no-store and do not expose staging caches',async()=>{
  setup();const cache=await caches.open('tonplaygram-pack-demo-v1');await cache.put(origin+'/demo.glb',new Response('old'));assert.equal(await matchGamePackCache(new Request(origin+'/demo.glb')),null);await cache.put(origin+GAME_PACK_COMPLETE_PATH,new Response('complete'));
  routeFetch=async()=>new Response('new');installGamePackFetchInterceptor();assert.equal(await (await window.fetch('/demo.glb')).text(),'old');assert.equal(await (await window.fetch('/demo.glb',{cache:'no-store'})).text(),'new');
  const self={caches:new MemoryStorage(),location:{origin},fetch:async()=>new Response('new')};const workerCache=await self.caches.open('tonplaygram-pack-demo-v1');await workerCache.put(origin+'/demo.glb',new Response('old'));await workerCache.put(origin+GAME_PACK_COMPLETE_PATH,new Response('complete'));
  vm.runInNewContext(await readFile('webapp/public/pwa/game-pack-service-worker.js','utf8'),{self,Request,URL,Symbol,Promise});
  assert.equal(await (await self.fetch(new Request(origin+'/demo.glb'))).text(),'old');assert.equal(await (await self.fetch(new Request(origin+'/demo.glb'),{cache:'no-store'})).text(),'new');
});
test('a successful catalog fetch survives full metadata storage',async()=>{
  setup();caches.open=async()=>{throw new DOMException('full','QuotaExceededError');};
  const catalog=await loadGamePackCatalog({force:true,fetchImpl:async()=>Response.json({packs:[pack('available')]})});assert.equal(catalog.packs[0].id,'available');
});
test('production packs include executable chunks and media remain in native core',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'packs-built-'));
 try{
  await mkdir(path.join(root,'assets'),{recursive:true});await writeFile(path.join(root,'index.html'),'<div>App</div>');await writeFile(path.join(root,'assets','app-hash.js'),'game code');await writeFile(path.join(root,'assets','app-hash.css'),'body{}');
  const catalog=await generateBuiltGamePacks(root),runtime=catalog.packs.find(p=>p.id==='shared-game-runtime');assert.equal(runtime.assetCount,3);
  for(const p of catalog.packs.filter(p=>!p.hidden))assert.ok(p.dependencies.includes(runtime.id));
  const manifest=JSON.parse(await readFile(path.join(root,'pwa/game-packs/shared-game-runtime.json'),'utf8'));assert.ok(manifest.assets.every(a=>a.nativeRemovable===false));
 }finally{await rm(root,{recursive:true,force:true});}
});

test('main service worker bypasses stale runtime cache for installer requests',async()=>{
 const listeners=new Map();let networkCalls=0,cacheReads=0;
 const self={location:{origin},addEventListener:(name,fn)=>listeners.set(name,fn)};
 const context={self,URL,Request,Response,Symbol,Promise,Set,Map,console,
  importScripts:()=>{},fetch:async()=>{networkCalls++;return new Response('current');},
  caches:{open:async()=>{cacheReads++;return {match:async()=>new Response('stale')};}}};
 vm.runInNewContext(await readFile('webapp/public/service-worker.js','utf8'),context);
 let result;listeners.get('fetch')({request:new Request(origin+'/assets/demo.glb',{cache:'no-store'}),respondWith:p=>{result=p;}});
 assert.equal(await (await result).text(),'current');assert.equal(cacheReads,0);assert.equal(networkCalls,1);
});

test('unrelated cached entries cannot conceal an evicted asset or a lost dependency',async()=>{
 setup();const shared=pack('shared'),game=pack('demo','v1',['shared']),catalog={packs:[game,shared]};
 serve(catalog.packs,{shared:{'/human.glb':'human'},demo:{'/city.glb':'city'}});
 await installGamePack('demo',{catalog});
 const cache=await caches.open(getGamePackInstallations().shared.cacheName);await cache.delete(origin+'/human.glb');await cache.put(origin+'/unrelated.glb',new Response('other'));
 await reconcileGamePackInstallations();assert.equal(getGamePackStatus(shared),'partial');assert.equal(getGamePackStatus(game),'partial');
 await installGamePack('demo',{catalog});assert.equal(getGamePackStatus(shared),'installed');assert.equal(getGamePackStatus(game),'installed');assert.equal(await (await cache.match(origin+'/human.glb')).text(),'human');
});
test('removed games cannot start downloads from the current catalog',async()=>{
 setup();let fetched=false;routeFetch=async()=>{fetched=true;throw Error('unexpected');};
 for(const id of ['tirana-streets','jetski-royal', 'oligarchs']) {
  await assert.rejects(installGamePack(id,{catalog:FALLBACK_GAME_PACK_CATALOG}),/Unknown game pack/);
 }
 assert.equal(fetched,false);
 assert.ok(GAME_PACK_DEFINITIONS.find(p=>p.id==='racing-royal').dependencies.includes('shared-tirana-city'));
});
test('old cached metadata cannot restore removed games while Racing remains available',async()=>{
 setup();const packs=[pack('tirana-streets'),pack('jetski-royal'),pack('oligarchs'),pack('racing-royal')];
 const cache=await caches.open('tonplaygram-pack-metadata-v1');
 await cache.put(origin+'/pwa/game-packs/index.json',Response.json({packs}));
 const city=await caches.open('tonplaygram-pack-tirana-streets-v1');
 await city.put(origin+'/assets/tirana-streets/city.glb',new Response('shared city'));
 const catalog=await loadGamePackCatalog({force:true,fetchImpl:async()=>{throw Error('offline');}});
 assert.deepEqual(catalog.packs.map(p=>p.id),['racing-royal']);
 assert.equal(await (await city.match(origin+'/assets/tirana-streets/city.glb')).text(),'shared city');
});
