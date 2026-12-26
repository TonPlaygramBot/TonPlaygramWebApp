import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script=fs.readFileSync(new URL('../webapp/public/service-worker.js', import.meta.url),'utf8');
const origin='https://tpg.invalid';
const fixture=(faults={})=>{
 const hooks=new Map();
 let network=0; const lifetime=[];
 const caches={async open(key){
  if(faults.open?.(key))throw new Error('storage open unavailable');
  return {async match(request){
   if(faults.match?.(key,request))throw new Error('storage match unavailable');
   return faults.cached?.(key,request);
  },async put(request,response){if(faults.put)throw new Error('cache write unavailable');return faults.putHook?.(request,response);}};
 }};
 const fetch=async()=>{network++;if(faults.offline)throw new TypeError('network unavailable');return new Response('fresh network', {headers:faults.headers});};
 const self={location:{origin},addEventListener:(name,handler)=>hooks.set(name,handler)};
 vm.runInNewContext(script,{self,caches,fetch,URL,Request,Response,Headers,Blob,Set});
 return {request(path,{mode='cors',...rest}={}){
  let result;
  const request={url:origin+path,mode,method:'GET',cache:'default',headers:new Headers(),...rest};
  hooks.get('fetch')({request,respondWith:value=>{result=value;},waitUntil:value=>{lifetime.push(value);}});
  return result;
 },network:()=>network,lifetime};
};
test('runtime CacheStorage.open rejection does not block an available city model',async()=>{
 const f=fixture({open:()=>true});
 assert.equal(await (await f.request('/assets/tirana-streets/player.glb')).text(),'fresh network');
 assert.equal(f.network(),1);
});
test('Cache.match rejection does not replace available city bytes',async()=>{
 const f=fixture({match:()=>true});
 assert.equal(await (await f.request('/assets/tirana-landmarks/facade.glb')).text(),'fresh network');
 assert.equal(f.network(),1);
});
test('a failed cache write does not replace a successful navigation',async()=>{
 const f=fixture({put:true});
 assert.equal(await (await f.request('/games/tiranastreets',{mode:'navigate'})).text(),'fresh network');
 assert.equal(f.network(),1);
});
test('offline navigation still tries the static shell when the runtime cache is inaccessible',async()=>{
 const f=fixture({offline:true,open:k=>k.includes('-runtime-'),cached:(k,r)=>k.includes('-static-')&&r==='/index.html'?new Response('offline shell'):undefined});
 assert.equal(await (await f.request('/games/tiranastreets',{mode:'navigate'})).text(),'offline shell');
});
test('offline model still loads cached bytes and auth/API remains untouched',async()=>{
 const f=fixture({offline:true,cached:()=>new Response('cached model')});
 assert.equal(await (await f.request('/assets/tirana-streets/player.glb')).text(),'cached model');
 assert.equal(f.request('/api/profile'),undefined);
 assert.equal(f.request('/assets/tirana-streets/private.glb',{headers:new Headers({authorization:'Bearer fixture'})}),undefined);
 assert.equal(f.network(),1);
});

const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('cold Tirana document responds before storage and holds a synchronous worker lifetime',async()=>{
 const writes=[];
 let release, started, timer;
 const writeStarted=new Promise(resolve=>{started=resolve;});
 const gate=new Promise(resolve=>{release=resolve;});
 const f=fixture({putHook:async (request,response)=>{
  writes.push({url:request.url,body:await response.text()});
  started();
  await gate;
 }});
 try {
  const response=f.request('/games/tiranastreets/lobby',{mode:'navigate'});
  assert.equal(f.lifetime.length,1);
  assert.equal(await (await response).text(),'fresh network');
  await Promise.race([writeStarted,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('write never started')),2000);})]);
  assert.deepEqual(writes,[{url:origin+'/games/tiranastreets/lobby',body:'fresh network'}]);
  let closed=false;
  void f.lifetime[0].then(()=>{closed=true;});
  await tick();
  assert.equal(closed,false);
  release();
  await f.lifetime[0];
  assert.equal(closed,true);
 } finally { clearTimeout(timer);release(); }
});

test('one known-length original model copy while storage holds; lookalike and auth stay out of this policy',async()=>{
 const route='/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb';
 const writes=[];
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const f=fixture({headers:{'content-length':'13'},putHook:async request=>{
  writes.push(request.url);
  await gate;
 }});
 try {
  const first=f.request(route);
  const second=f.request(route+'?second=1');
  assert.equal(f.lifetime.length,2);
  for(const value of [first,second])assert.equal(await (await value).text(),'fresh network');
  await tick();
  assert.equal(writes.length,1);
  assert.equal(f.request(route,{headers:new Headers({authorization:'Bearer fixture'})}),undefined);
  assert.equal(f.lifetime.length,2);
  release();
  await Promise.all(f.lifetime);
  assert.equal(await (await f.request(route+'.bak')).text(),'fresh network');
  assert.equal(f.lifetime.length,2);
 } finally { release(); }
});
