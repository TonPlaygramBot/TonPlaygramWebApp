import assert from 'node:assert/strict';
import test from 'node:test';
import {ROYALE_PICKUP_SECONDS as duration,sampleRoyalePickup} from '../webapp/src/games/tiranastreets-november/street-career/royalePickupMotion.mjs';

test('pickup is absent before, after, or when the rig cannot gesture',()=>{
  for (const [now,start,allowed] of [[0,0,true],[.4,undefined,true],[1,0,true],[.5,0,false],[0,1,true],[NaN,0,true]]) {
    assert.equal(sampleRoyalePickup(now,start,allowed,0),undefined);
  }
});
test('authored trajectory remains bounded and settles near both endpoints',()=>{
  const first=sampleRoyalePickup(.001,0,true,0),last=sampleRoyalePickup(duration-.001,0,true,0);
  assert.ok(Math.hypot(first.x,first.y,first.z)<.002);
  assert.ok(Math.hypot(last.x,last.y,last.z)<.002);
  let peak=0;
  for(let t=.001;t<duration;t+=.001){
    const {x,y,z,release}=sampleRoyalePickup(t,0,true,0);
    const distance=Math.hypot(x,y,z);
    assert.ok(distance<.24&&release>=0&&release<=.85);
    peak=Math.max(peak,distance);
  }
  assert.ok(peak>.20);
});
test('running attenuates the hand gesture but does not extend its duration',()=>{
  const still=sampleRoyalePickup(.4,0,true,0),running=sampleRoyalePickup(.4,0,true,8);
  assert.ok(running.release<still.release/2);
  assert.ok(Math.abs(running.x)<Math.abs(still.x)/2);
  assert.equal(sampleRoyalePickup(duration,0,true,8),undefined);
});
