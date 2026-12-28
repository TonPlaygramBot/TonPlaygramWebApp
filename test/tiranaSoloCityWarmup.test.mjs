import assert from 'node:assert/strict';
import test from 'node:test';
import {createCityAssetByteCache} from '../webapp/src/games/tiranastreets-november/cityAssetBytes.mjs';
import {SOLO_CITY_PATH, warmSoloCity} from '../webapp/src/games/tiranastreets-november/soloCityWarmup.mjs';

test('Save-Data, 2G and a cancelled route do not prewarm the city', async () => {
  let n=0;
  const load=()=>{n++;};
  for (const connection of [{saveData:true}, {effectiveType:'2g'}, {effectiveType:'slow-2g'}])
    assert.equal(await warmSoloCity({connection,load}),false);
  assert.equal(await warmSoloCity({signal:AbortSignal.abort(),load}),false);
  assert.equal(n,0);
});

test('warm and live loaders share one cold network request, and warm reuse starts none', async () => {
  const bytes=new ArrayBuffer(20),header=new DataView(bytes);
  header.setUint32(0,0x46546c67,true);header.setUint32(4,2,true);header.setUint32(8,20,true);
  let count=0,release;
  const cached=createCityAssetByteCache({fetcher:()=>{count++;return new Promise(resolve=>{release=()=>resolve({ok:true,arrayBuffer:async()=>bytes});});}});
  const route=new AbortController();
  const early=warmSoloCity({signal:route.signal,load:cached.load});
  const nowRequired=cached.load(SOLO_CITY_PATH);
  route.abort();
  assert.equal(await early,false,'abandoned subscriber leaves live request intact');
  release();assert.equal(await nowRequired,bytes);
  assert.equal(await warmSoloCity({load:cached.load}),true);
  assert.equal(count,1);
  cached.clear();
});

test('optional warmup failure resolves false and does not block core error handling', async () => {
  assert.equal(await warmSoloCity({load:()=>{throw Error('synthetic network unavailable');}}),false);
});

test('slow startup still reuses the warmed city and restores the normal cache lifetime on play', async () => {
  const bytes = new ArrayBuffer(20), header = new DataView(bytes);
  header.setUint32(0,0x46546c67,true);header.setUint32(4,2,true);header.setUint32(8,20,true);
  let count=0, time=0;
  const cache=createCityAssetByteCache({now:()=>time,fetcher:async()=>{
    count++;
    return {ok:true,arrayBuffer:async()=>bytes};
  }});
  const play=()=>cache.load(SOLO_CITY_PATH,{priority:true});
  assert.equal(await warmSoloCity({load:cache.load}),true);
  time=146000;
  await play();
  assert.equal(count,1);
  time+=89000;
  await play();
  assert.equal(count,1);
  time+=2000;
  await play();
  assert.equal(count,2);
  cache.clear();
  await warmSoloCity({load:cache.load});
  time+=181000;
  await play();
  assert.equal(count,4);
  cache.clear();
});

test('the live city gets one full transfer window when it takes over an active warmup', async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const signals=[];
  const cache=createCityAssetByteCache({fetcher:(_, {signal})=>new Promise((resolve,reject)=>{
    signals.push(signal);
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  })});
  const warm=warmSoloCity({load:cache.load});
  t.mock.timers.tick(59000);
  const live=cache.load(SOLO_CITY_PATH,{priority:true});
  t.mock.timers.tick(1000);
  assert.equal(signals[0].aborted,false);
  t.mock.timers.tick(58000);
  const second=cache.load(SOLO_CITY_PATH,{priority:true});
  t.mock.timers.tick(1000);
  assert.equal(signals.length,1);
  assert.equal(signals[0].aborted,true);
  assert.equal(await warm,false);
  await assert.rejects(live,{name:'AbortError'});
  await assert.rejects(second,{name:'AbortError'});
  cache.clear();
});

test('play during a warmup abort never subscribes to the dying transfer', async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const bytes=new ArrayBuffer(20),header=new DataView(bytes);
  header.setUint32(0,0x46546c67,true);header.setUint32(4,2,true);header.setUint32(8,20,true);
  let calls=0;
  const cache=createCityAssetByteCache({maxActive:1,fetcher:(_, {signal})=>{
    if(++calls===1)return new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    });
    return Promise.resolve({ok:true,arrayBuffer:async()=>bytes});
  }});
  const warm=warmSoloCity({load:cache.load});
  t.mock.timers.tick(60000);
  const live=cache.load(SOLO_CITY_PATH,{priority:true});
  assert.equal(await warm,false);
  assert.equal(await live,bytes);
  assert.equal(calls,2);
  cache.clear();
});
