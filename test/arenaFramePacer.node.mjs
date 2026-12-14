import test from 'node:test';
import assert from 'node:assert/strict';
import {createArenaFramePacer} from '../webapp/src/games/shared/arenaFramePacer.js';

for(const [hz,fps] of [[90,60],[120,90],[144,60],[120,30],[60,60],[60,120]]) {
  test(`arena draws at ${fps} fps on a ${hz} Hz RAF clock up to the display limit`,()=>{
    const pacer=createArenaFramePacer();
    let draws=0, elapsed=0;
    for(let i=0;i<=hz*10;i++){
      const now=Math.round(i*1000/hz);
      const dt=pacer.take(now,1000/fps);
      if(dt===null)continue;
      draws++;
      elapsed+=dt;
      assert.equal(elapsed,now);
    }
    assert.equal(draws,Math.min(hz,fps)*10+1);
    assert.equal(elapsed,10_000);
  });
}

test('a background tab drops the excess time and resumes at the selected rate',()=>{
  const frames=createArenaFramePacer();
  assert.equal(frames.take(0,20,50),0);
  assert.equal(frames.take(8,20,50),null);
  assert.equal(frames.take(300_013,20,50),50);
  assert.equal(frames.take(300_021,20,50),null);
  assert.equal(frames.take(300_034,20,50),21);
  assert.equal(frames.take(300_054,20,50),20);
});

test('quality changes, duplicate callbacks and replay resets preserve independent clocks',()=>{
  const live=createArenaFramePacer();
  const replay=createArenaFramePacer();
  assert.equal(live.take(12,40),0);
  assert.equal(live.take(22,40),null);
  assert.equal(live.take(32,20),20);
  assert.equal(live.take(32,20),null);
  assert.equal(live.take(20,20),null);
  assert.equal(replay.take(32,20),0);
  assert.equal(replay.take(52,20),20);
  live.reset();
  assert.equal(live.take(52,40),0);
  assert.equal(live.take(72,40),null);
  assert.equal(replay.take(72,20),20);
});
