import assert from 'node:assert/strict';
import test from 'node:test';
import {CAREER_FRAME_RATES,careerTargetFps,readCareerTargetFps,CareerFrameBenchmark} from '../webapp/src/games/tiranastreets-november/street-career/careerFrameBenchmark.mjs';

test('only Career targets 50 and 60, older saved high targets migrate to 60 without changing other preferences', () => {
  assert.deepEqual(CAREER_FRAME_RATES,[50,60]);
  for (const bad of [undefined,75,90,120,0,NaN,'50']) assert.equal(careerTargetFps(bad),60);
  assert.equal(careerTargetFps(50),50);
  assert.equal(readCareerTargetFps({getItem:()=>null},50),50);
  assert.equal(readCareerTargetFps({getItem:()=>null},120),60);
  assert.equal(readCareerTargetFps({getItem:()=>'50'},120),50);
  assert.equal(readCareerTargetFps({getItem:()=>{throw Error()}},90),60);
});
test('counts completed frames and unrounded percentiles for a genuine minute at 60 FPS', () => {
  const stats=new CareerFrameBenchmark();
  let receipt;
  for (let i=0;i<=3600;i++) receipt=stats.record(i*1000/60,true,'high');
  assert.equal(receipt.phase,'complete');
  assert.equal(receipt.samples,3600);
  assert.equal(receipt.fps,60);
  assert.equal(receipt.overBudget,0);
  for (const actual of [receipt.p50,receipt.p95,receipt.p99,receipt.longestMs])
    assert.ok(Math.abs(actual-1000/60)<1e-8);
  assert.equal(stats.record(62000,true,'high'),receipt);
});
test('counts slow completed-render intervals rather than reporting a nominal 60', () => {
  const stats=new CareerFrameBenchmark();
  let now=0, receipt=stats.record(now,true,'high');
  for (let i=1;receipt.phase!=='complete';i++){
    now+=i%60===0?1000/30:1000/60;
    receipt=stats.record(now,true,'high');
  }
  assert.equal(receipt.samples,3541);
  assert.ok(receipt.fps<59.1 && receipt.fps>59);
  assert.ok(receipt.p99>33 && receipt.p95<17);
  assert.equal(receipt.overBudget,59);
});
test('retains an entire active stall; never divides out missed frames', () => {
  const stats=new CareerFrameBenchmark();
  stats.record(0,true,'high');
  const receipt=stats.record(65000,true,'high');
  assert.equal(receipt.phase,'complete');
  assert.equal(receipt.samples,1);
  assert.equal(receipt.longestMs,65000);
  assert.equal(receipt.durationMs,65000);
  assert.equal(receipt.overBudget,1);
  assert.ok(receipt.fps<.02);
});
test('hidden/pause/context interruption, resolution and quality changes invalidate incomparable samples', () => {
  const stats=new CareerFrameBenchmark();
  stats.record(0,true,'high');
  assert.equal(stats.record(2000,true,'high').seconds,2);
  assert.equal(stats.record(9000,false,'high'),undefined);
  assert.equal(stats.record(90000,true,'high').seconds,0);
  assert.equal(stats.record(92000,true,'high').seconds,2);
  assert.equal(stats.record(93000,true,'high:resize').seconds,0);
  assert.equal(stats.record(92000,true,'high:resize').seconds,0);
  assert.equal(stats.record(NaN,true,'high:resize'),undefined);
  assert.equal(stats.record(200000,true,'high:resize').seconds,0);
  stats.suspend();
  assert.equal(stats.record(300000,true,'high:resize').seconds,0);
});
test('uses one progress receipt per elapsed second and pins the completed measurement', () => {
  const stats=new CareerFrameBenchmark();
  const beginning=stats.record(0,true,'high');
  assert.equal(stats.record(16,true,'high'),beginning);
  assert.equal(stats.record(999,true,'high'),beginning);
  const next=stats.record(1000,true,'high');
  assert.equal(next.seconds,1);
  assert.equal(stats.record(1016,true,'high'),next);
  assert.equal(stats.record(1016,true,'high'),next);
});

test('observed 120 Hz callbacks remain separate from a 60 FPS completed-render cadence', () => {
  const stats=new CareerFrameBenchmark();
  let receipt;
  for(let i=0;i<=7200;i++) {
    const now=i*1000/120;
    stats.recordCallback(now);
    if(i%2===0)receipt=stats.record(now,true,'high');
  }
  assert.equal(receipt.phase,'complete');
  assert.equal(receipt.fps,60);
  assert.equal(receipt.samples,3600);
  assert.equal(receipt.callbackIntervals,7199);
  assert.ok(Math.abs(receipt.callbackHz-120)<1e-8);
  assert.ok(receipt.callbackDurationMs<receipt.durationMs);
});
test('a render stall is one slow interval and one callback interval; pause resets both clocks', () => {
  const stats=new CareerFrameBenchmark();
  stats.record(0,true,'high');
  stats.recordCallback(10);
  stats.recordCallback(20);
  assert.equal(stats.record(30000,true,'high').phase,'progress');
  stats.suspend();
  stats.record(100000,true,'high');
  stats.recordCallback(100020);
  stats.recordCallback(165000);
  const receipt=stats.record(165000,true,'high');
  assert.equal(receipt.phase,'complete');
  assert.equal(receipt.overBudget,1);
  assert.equal(receipt.callbackIntervals,1);
  assert.equal(receipt.longestMs,65000);
  assert.equal(receipt.callbackDurationMs,64980);
});
