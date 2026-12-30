import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CAREER_TURI, loadCareerAppearanceWithin} from '../webapp/src/games/tiranastreets-november/street-career/careerAppearanceGate.mjs';
import {createPlayerByteCache} from '../webapp/src/games/tiranastreets-november/playerModelBytes.mjs';
import {warmCareerPlayer} from '../webapp/src/games/tiranastreets-november/soloCityWarmup.mjs';

function pendingModel() {
  const requests = [];
  const cache = createPlayerByteCache({fetcher: (url, {signal}) => new Promise((resolve, reject) => {
    requests.push({url, signal, resolve});
    signal.addEventListener('abort', () => reject(signal.reason), {once:true});
  })});
  return {cache, requests};
}

test('Career avoids early model traffic for data saving, 2G or a cancelled route', async () => {
  let attempts = 0;
  const load = () => attempts++;
  for (const connection of [{saveData:true}, {effectiveType:'slow-2g'}, {effectiveType:'2g'}])
    assert.equal(await warmCareerPlayer({connection, load}), false);
  assert.equal(await warmCareerPlayer({signal:AbortSignal.abort(), load}), false);
  assert.equal(attempts, 0);
});

test('a warm Turi is still verified with the real SHA-256 before parse, without a second transfer', async t => {
  const {cache, requests} = pendingModel();
  t.after(() => cache.clear());
  const bytes = await readFile(new URL('../webapp/public'+CAREER_TURI.url, import.meta.url));
  const warm = warmCareerPlayer({load:cache.load});
  assert.equal(requests[0].url, CAREER_TURI.url);
  requests[0].resolve(new Response(bytes));
  assert.equal(await warm, true);
  assert.equal(cache.byteLength, CAREER_TURI.size);
  const read = (url, signal) => cache.load(url, {signal});
  const model = {};
  const parse = async (data, url) => {
    assert.equal(url, CAREER_TURI.url);
    assert.equal(data.byteLength, bytes.length);
    return model;
  };
  assert.equal(await loadCareerAppearanceWithin({read, parse}), model);
  assert.equal(requests.length, 1);
  // A valid header alone is never sufficient for the selected appearance.
  new Uint8Array(await read(CAREER_TURI.url))[bytes.length-1] ^= 1;
  await assert.rejects(loadCareerAppearanceWithin({read, parse:assert.fail}), {code:'wrong-identity'});
});

test('only the first live subscriber promotes a warm transfer and gets the full download deadline', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const {cache, requests} = pendingModel();
  const route = new AbortController();
  const warm = warmCareerPlayer({signal:route.signal, load:cache.load});
  t.mock.timers.tick(44000);
  const active = cache.load(CAREER_TURI.url);
  route.abort();
  assert.equal(await warm, false);
  t.mock.timers.tick(44000);
  assert.equal(requests[0].signal.aborted, false);
  const another = cache.load(CAREER_TURI.url);
  assert.equal(requests.length, 1);
  t.mock.timers.tick(1000);
  assert.equal(requests[0].signal.aborted, true);
  await Promise.all([active, another].map(p => assert.rejects(p, {name:'AbortError'})));
});

test('an expired preload cannot poison a retry, even before its rejection reaches the cache', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const {cache, requests} = pendingModel();
  const warm = warmCareerPlayer({load:cache.load});
  t.mock.timers.tick(45000);
  const live = cache.load(CAREER_TURI.url);
  assert.equal(requests.length, 2);
  assert.equal(await warm, false);
  assert.equal(requests[1].signal.aborted, false);
  cache.clear();
  await assert.rejects(live, {name:'AbortError'});
});

test('leaving during warmup releases the only download and allows a fresh attempt', async () => {
  const {cache, requests} = pendingModel();
  const c = new AbortController();
  const warm = warmCareerPlayer({load:cache.load, signal:c.signal});
  c.abort();
  assert.equal(await warm, false);
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(cache.size, 0);
  const retry = warmCareerPlayer({load:cache.load});
  requests[1].resolve(new Response(null, {status:503}));
  assert.equal(await retry, false);
});

test('stream the player into one owned buffer with a split GLB header and compressed HTTP length', async t => {
  const source = Uint8Array.from({length:61},(_,i)=>i);
  const header = new DataView(source.buffer);
  header.setUint32(0,0x46546c67,true);
  header.setUint32(4,2,true);
  header.setUint32(8,source.byteLength,true);
  const cache = createPlayerByteCache({fetcher: async () => new Response(new ReadableStream({
    start(controller) {
      let at=0;
      for(const end of [0,1,3,11,12,14,41,61]) {
        controller.enqueue(source.subarray(at,end));
        at=end;
      }
      controller.close();
    }
  }),{headers:{'content-length':'45'}})});
  t.after(()=>cache.clear());
  const bytes = await cache.load('actor');
  assert.deepEqual(new Uint8Array(bytes),source);
  source.fill(0);
  assert.equal(new Uint8Array(bytes)[60],60);
  assert.equal(bytes,await cache.load('actor'));
});

test('reject oversized, incomplete and excess decoded model bytes before caching', async () => {
  for(const [size,length] of [[25*1024*1024,32],[31,32],[33,32],[32,9],[0,32]]){
    const header=new DataView(new ArrayBuffer(32));
    header.setUint32(0,0x46546c67,true);
    header.setUint32(4,2,true);
    header.setUint32(8,size,true);
    const cache=createPlayerByteCache({fetcher: async()=>new Response(header.buffer.slice(0,length))});
    await assert.rejects(cache.load('actor'),/24 MB|complete GLB/);
    assert.equal(cache.byteLength,0);
  }
});

function timedPlayer(t, options={}) {
  t.mock.timers.enable({apis:['setTimeout']});
  let now=0, requests=0;
  const cache=createPlayerByteCache({...options,now:()=>now,fetcher:async()=>{
    requests++;
    const header=new DataView(new ArrayBuffer(32));
    header.setUint32(0,0x46546c67,true);
    header.setUint32(4,2,true);
    header.setUint32(8,32,true);
    return new Response(header.buffer);
  }});
  t.after(()=>cache.clear());
  return {cache,requests:()=>requests,advance(ms){now+=ms;t.mock.timers.tick(ms);}};
}

test('Career accepts the prepared body after a long cold entry and restores the normal lifetime only once',async t=>{
  const {cache,advance,requests}=timedPlayer(t);
  assert.equal(await warmCareerPlayer({load:cache.load}),true);
  advance(163041);
  const body=await cache.load(CAREER_TURI.url);
  assert.equal(requests(),1);
  advance(119999);
  assert.equal(await cache.load(CAREER_TURI.url),body);
  advance(1);
  assert.equal(cache.byteLength,0);
  await cache.load(CAREER_TURI.url);
  assert.equal(requests(),2);
});

test('an unused preparation expires, repeated warm-ups cannot slide its deadline and live reads still expire normally',async t=>{
  const {cache,advance,requests}=timedPlayer(t);
  const warm=()=>warmCareerPlayer({load:cache.load});
  await warm();
  advance(119999);
  await warm();
  advance(120000);
  assert.equal(cache.size,1);
  advance(1);
  assert.equal(cache.byteLength,0);
  await cache.load(CAREER_TURI.url);
  advance(120000);
  assert.equal(cache.size,0);
  assert.equal(requests(),2);
});

test('a picker hit can be prepared for Career without pinning the entry or bypassing the byte budget',async t=>{
  const {cache,advance,requests}=timedPlayer(t,{maxBytes:32,maxEntries:2});
  const preview=await cache.load(CAREER_TURI.url);
  advance(119000);
  await warmCareerPlayer({load:cache.load});
  advance(163041);
  assert.equal(await cache.load(CAREER_TURI.url),preview);
  assert.equal(requests(),1);
  await cache.load('another.glb',{warming:true});
  assert.equal(cache.size,1);
  assert.equal(cache.byteLength,32);
  await cache.load(CAREER_TURI.url);
  assert.equal(requests(),3);
});
