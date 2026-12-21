import test from 'node:test';
import assert from 'node:assert/strict';
import {reelProgress,reelTravel,reelAngle,REEL_END_MS} from './jackpotReelMotion.mjs';

const close=(a,b,epsilon=1e-8)=>Math.abs(a-b)<epsilon;
test('all reels land on the chosen angle, monotonically, without overshooting',()=>{
 for(let i=0;i<3;i++)for(let from=0;from>-7;from-=.57)for(let target=0;target>-7;target-=.49){
  const distance=reelTravel(from,target,i), end=reelAngle(from,distance,i,REEL_END_MS);
  assert.ok(close(Math.sin(end),Math.sin(target))&&close(Math.cos(end),Math.cos(target)));
  let last=from;
  for(let dt=0;dt<=REEL_END_MS;dt+=8){
   const v=reelAngle(from,distance,i,dt);assert.ok(v>=last-1e-9&&v<=end+1e-9);last=v;
  }
 }
});
test('three acceleration bands have continuous velocity at both joins',()=>{
 for(const t of [.19,.47]){
  const epsilon=.000001,f=reelProgress;
  const from=(f(t)-f(t-epsilon))/epsilon,to=(f(t+epsilon)-f(t))/epsilon;
  assert.ok(close(from,to,.00001));
 }
 assert.equal(reelProgress(0),0);assert.equal(reelProgress(1),1);
});
