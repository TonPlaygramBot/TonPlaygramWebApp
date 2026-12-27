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
