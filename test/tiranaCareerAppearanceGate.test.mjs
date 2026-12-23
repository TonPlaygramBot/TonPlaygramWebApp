import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {isStrictCareerEntry, loadExactCareerAppearance, browserSha256, withinCareerAppearance, loadCareerAppearanceWithin, CAREER_TURI} from '../webapp/src/games/tiranastreets-november/street-career/careerAppearanceGate.mjs';
const bytes = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]);
const asset = {id:'turi',url:'/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb',size:bytes.byteLength,sha256:createHash('sha256').update(bytes).digest('hex')};

test('exact public Career link only; story, Explore, Royale, and online remain unchanged', () => {
  const actual = '?mode=ai&activity=street-career';
  assert.equal(isStrictCareerEntry(actual),true);
  assert.equal(isStrictCareerEntry(actual,true),false);
  for (const q of ['', '?activity=explore', '?mode=ai', '?mode=online&activity=street-career', '?mode=revolucion&activity=street-career', '?mode=royale-vs-ai&activity=street-career', '?mode=ai&activity=career']) assert.equal(isStrictCareerEntry(q),false);
});
test('one canonical read, real digest and parse; no attachment claim', async () => {
  const calls = [], model = {};
  const result = await loadExactCareerAppearance(asset, {
    read: async url=>{calls.push(url);return bytes;},
    digest: browserSha256,
    parse: async (input,url)=>{assert.equal(input,bytes);assert.equal(url,asset.url);return model;}
  });
  assert.deepEqual(calls,[asset.url]);
  assert.deepEqual(result,{model,receipt:asset,cancelled:false});
  assert.equal('didAttach' in result.receipt,false);
});
test('download, size, hash and parse failures never try the legacy alias', async () => {
  const faults = [
    ['download-failed',async()=>{throw Error('HTTP');},undefined, false],
    ['wrong-size',async()=>bytes.slice(0,2),undefined,false],
    ['wrong-identity',async()=>new Uint8Array(bytes.length),undefined,false],
    ['verification-unavailable',async()=>bytes,async()=>{throw Error('crypto');},false],
    ['parse-failed',async()=>bytes,undefined,true]
  ];
  for (const [code, read, digest, parsed] of faults) {
    const calls = [];let parseCalls = 0;
    await assert.rejects(loadExactCareerAppearance(asset,{
      read:async url=>{calls.push(url);return read();},
      digest:digest??browserSha256,
      parse:async()=>{parseCalls++;throw Error('bad parse');}
    }),{name:'CareerAppearanceError',code});
    assert.deepEqual(calls,[asset.url]);
    assert.equal(parseCalls,parsed?1:0);
  }
});
test('aborted if possible, a late parse returns its model for explicit disposal', async () => {
  const controller = new AbortController(),model={};
  const res = await loadExactCareerAppearance(asset,{
    read:async()=>bytes,digest:browserSha256,
    parse:async()=>{controller.abort();return model;},
    signal:controller.signal
  });
  assert.equal(res.cancelled,true);
  assert.equal(res.model,model);
  await assert.rejects(loadExactCareerAppearance(asset,{signal:controller.signal}),{code:'cancelled'});
});

test('real bounded wrapper signals a hung read, settles without parse and touches canonical URL only', async () => {
  const touched = []; let signal;
  await assert.rejects(loadCareerAppearanceWithin({
    read:(url,requestSignal)=>{touched.push(url);signal=requestSignal;return new Promise(()=>{});},
    parse:()=>assert.fail('should not parse'),
    disposeLate:()=>assert.fail('no parsed model to dispose'),
    timeoutMs:12
  }),{code:'appearance-timeout'});
  assert.equal(signal.aborted,true);
  assert.deepEqual(touched,[CAREER_TURI.url]);
});
test('the timed-out actual loader gate disposes a late-parsed scene exactly once', async () => {
  let finishParse, enteredParse;
  const began = new Promise(resolve=>{enteredParse=resolve;});
  const models=[];
  const finished = withinCareerAppearance(signal=>loadExactCareerAppearance(asset,{
    read:async()=>bytes,digest:browserSha256,signal,
    parse:()=>{enteredParse();return new Promise(resolve=>{finishParse=resolve;});}
  }),{timeoutMs:30,disposeLate:model=>models.push(model)});
  const rejected = assert.rejects(finished,{code:'appearance-timeout'});
  await began;
  await rejected;
  const lateModel={scene:{}};
  finishParse(lateModel);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(models,[lateModel]);
});
test('host abort beats deadline and a clean retry owns a separate result', async () => {
  const c=new AbortController();
  const read=async()=>bytes;
  const state=[];
  let end,begin;
  const started=new Promise(resolve=>{begin=resolve;});
  const pending=withinCareerAppearance(signal=>loadExactCareerAppearance(asset,{
    read,digest:browserSha256,signal,parse:()=>{begin();return new Promise(resolve=>{end=resolve;});}
  }),{signal:c.signal,timeoutMs:100,disposeLate:m=>state.push(m)});
  const aborted=assert.rejects(pending,{code:'cancelled'});
  await started;c.abort();await aborted;
  const good={scene:{}}; const result=await withinCareerAppearance(signal=>loadExactCareerAppearance(asset,{
    read,digest:browserSha256,signal,parse:async()=>good
  }),{timeoutMs:100,disposeLate:m=>state.push(m)});
  const stale={scene:{}};end(stale);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(result,good);
  assert.deepEqual(state,[stale]);
});
