import assert from 'node:assert/strict';
import test from 'node:test';
import {createCityAssetByteCache} from '../webapp/src/games/tiranastreets/cityAssetBytes.mjs';
import {stageOptionalVisualBytes} from '../webapp/src/games/tiranastreets-november/revolucion/stageOptionalVisualBytes.mjs';
const deferred = () => { let resolve, reject; const promise = new Promise((yes,no) => {resolve=yes;reject=no;}); return {promise,resolve,reject}; };
const turn = async () => { await Promise.resolve(); await Promise.resolve(); };
test('optional transfer starts during the required download and keeps exact bytes for later parse',async()=>{
  const owner=new AbortController(), core=deferred(), volunteer=deferred();
  const calls=[], bytes=new ArrayBuffer(32);
  let coreFinished=false;
  const primary=core.promise.then(()=>{coreFinished=true;calls.push('core ready');});
  const staged=stageOptionalVisualBytes(owner.signal,signal=>{
    assert.equal(signal.aborted,false); assert.equal(coreFinished,false);
    calls.push('optional start'); return volunteer.promise;
  });
  await turn();
  assert.deepEqual(calls,['optional start']);
  volunteer.resolve(bytes);
  core.resolve();
  await primary;
  assert.equal(await staged.bytes,bytes);
  staged.cancel();
  assert.deepEqual(calls,['optional start','core ready']);
});
test('failed optional transfer settles without retry or unhandled rejection',async()=>{
  const owner=new AbortController();let requests=0;
  const staged=stageOptionalVisualBytes(owner.signal,()=>{requests++; return Promise.reject(Error('offline'));});
  await turn();
  assert.equal(await staged.bytes,undefined);
  staged.cancel();
  assert.equal(requests,1);
});
test('owner abort or core failure cancels the optional subscriber',async()=>{
  for(const viaOwner of [true,false]){
    const owner=new AbortController(); let called=0,cancelled=0;
    const staged=stageOptionalVisualBytes(owner.signal,signal=>{
      called++;return new Promise((_,reject)=>signal.addEventListener('abort',()=>{cancelled++;reject(Error('cancelled'));},{once:true}));
    });
    await turn();
    if(viaOwner)owner.abort();else staged.cancel();
    assert.equal(await staged.bytes,undefined);
    assert.equal(called,1); assert.equal(cancelled,1);
    staged.cancel();
  }
});
test('pre-cancelled owners do not start the optional transfer; retry is fresh',async()=>{
  const owner=new AbortController();owner.abort();let calls=0;
  const read=()=>{calls++;return Promise.resolve(new ArrayBuffer(32));};
  assert.equal(await stageOptionalVisualBytes(owner.signal,read).bytes,undefined);
  assert.equal(calls,0);
  assert.ok(await stageOptionalVisualBytes(new AbortController().signal,read).bytes instanceof ArrayBuffer);
  assert.equal(calls,1);
});
test('late resolution after abort may not supply a model',async()=>{
  const owner=new AbortController(), read=deferred();
  const staged=stageOptionalVisualBytes(owner.signal,()=>read.promise);
  await turn();owner.abort();read.resolve(new ArrayBuffer(32));
  assert.equal(await staged.bytes,undefined);
});

test('the existing GLB cache coalesces the optional transfer without cancelling another owner',async()=>{
  const header=new ArrayBuffer(20);const view=new DataView(header);
  view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,20,true);
  let downloads=0,aborts=0;const response=deferred();
  const cache=createCityAssetByteCache({fetcher:(_url,{signal})=>{
    downloads++;signal.addEventListener('abort',()=>{aborts++;},{once:true});return response.promise;
  }});
  const owner=new AbortController();
  const read=signal=>cache.load('same-visual.glb',{signal});
  const staged=stageOptionalVisualBytes(owner.signal,read);
  await turn();
  const other=read(new AbortController().signal);
  assert.equal(downloads,1);
  owner.abort();
  assert.equal(await staged.bytes,undefined);
  assert.equal(aborts,0);
  response.resolve({ok:true,arrayBuffer:async()=>header});
  assert.equal(await other,header);
  assert.equal(downloads,1);
  cache.clear();
});
