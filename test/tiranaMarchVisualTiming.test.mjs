import assert from 'node:assert/strict';
import test from 'node:test';
import {createMarchVisualTiming} from '../webapp/src/games/tiranastreets-november/street-career/city/marchVisualTiming.mjs';
import {createCityAssetByteCache} from '../webapp/src/games/tiranastreets/cityAssetBytes.mjs';
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve};};
test('one local record marks real elapsed phase times and first visual update only once',()=>{
  let time=100;const timing=createMarchVisualTiming(()=>time);
  time=107;timing.mark('importsReady');time=109;timing.mark('optionalBytesReady');
  time=112;timing.mark('requiredBytesReady');time=118;timing.mark('requiredParsed');
  time=122;timing.mark('optionalParsed');time=125;timing.mark('modelsReady');
  time=129;timing.mark('actorsReady');time=135;timing.mark('sceneReady');timing.finish('ready');
  time=137;timing.mark('firstVisualUpdate');time=150;timing.mark('firstVisualUpdate');
  timing.finish('cancelled');timing.mark('userName');
  assert.deepEqual(timing.record,{state:'ready',marks:{importsReady:7,optionalBytesReady:9,requiredBytesReady:12,requiredParsed:18,optionalParsed:22,modelsReady:25,actorsReady:29,sceneReady:35,firstVisualUpdate:37},cache:{}});
});
test('cancelled/failed records cannot get late phase or cache updates',()=>{
  for(const state of ['failed','cancelled']){
    const timing=createMarchVisualTiming(()=>5);
    timing.mark('requiredBytesFailed');timing.finish(state);
    timing.mark('sceneReady');timing.source('required','memory-ready');timing.finish('ready');
    assert.deepEqual(timing.record,{state,marks:{requiredBytesFailed:0},cache:{}});
    assert.deepEqual(createMarchVisualTiming(()=>8).record,{state:'loading',marks:{},cache:{}});
  }
});
test('actual cache reports new/shared/ready source without changing requests or bytes',async()=>{
  const header=new ArrayBuffer(20);const v=new DataView(header);
  v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,20,true);
  const response=deferred();let requests=0;
  const cache=createCityAssetByteCache({fetcher:()=>{requests++;return response.promise}});
  const reports=[];
  const observe=source=>reports.push(source);
  const a=cache.load('same.glb',{onSource:observe});
  const b=cache.load('same.glb',{onSource:observe});
  assert.deepEqual(reports,['new-transfer','shared-transfer']);assert.equal(requests,1);
  response.resolve({ok:true,arrayBuffer:async()=>header});
  assert.equal(await a,header);assert.equal(await b,header);
  assert.equal(await cache.load('same.glb',{onSource:observe}),header);
  assert.deepEqual(reports,['new-transfer','shared-transfer','memory-ready']);assert.equal(requests,1);
  assert.equal(await cache.load('same.glb',{onSource:()=>{throw Error('observer')}}),header);
  cache.clear();
});
