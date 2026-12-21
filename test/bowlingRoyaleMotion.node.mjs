import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOWLING_PIN_PROFILE, buildBowlingBallRoll, bowlingPinDirection, sampleBowlingPinFall
} from '../webapp/src/games/bowling-royale/bowlingMotion.mjs';
import { simulateBowlingRoll } from '../webapp/src/games/bowling-royale/bowlingCore.mjs';

const scale = { xScale:3.35, zScale:-1.13, radius:.29 };
const near = (a,b,tolerance=1e-10) => assert.ok(Math.abs(a-b)<tolerance, `${a} ≉ ${b}`);

test('a bowling ball rolls on the lane normal using rendered distance, not elapsed time alone', () => {
  const change=.21, step=change*scale.zScale;
  const path=[{t:0,x:0,z:0},{t:.08,x:0,z:change}];
  const [identity,turn]=buildBowlingBallRoll(path,scale);
  assert.deepEqual(identity,[0,0,0,1]);
  near(turn[0],-Math.sin(Math.abs(step)/scale.radius*.5));
  near(turn[1],0);
  near(turn[2],0);
  near(turn[3],Math.cos(Math.abs(step)/scale.radius*.5));
  const slowed=buildBowlingBallRoll([path[0],{...path[1],t:.2}],scale);
  assert.deepEqual(slowed[1],turn);
});

test('hook and lateral deflection rotate around a changed world axis with stable unit quaternions', () => {
  const samples=simulateBowlingRoll({start:-.22,aim:.18,power:.83,spin:.52}).ballPath;
  const orientation=buildBowlingBallRoll(samples,scale);
  assert.equal(samples.length,orientation.length);
  assert.ok(orientation.slice(2).some((q)=>Math.abs(q[2])>.02));
  assert.ok(orientation.every((q)=>Math.abs(Math.hypot(...q)-1)<1e-10));
  const stopped=buildBowlingBallRoll([samples[0],samples[1],{...samples[1],t:99}],scale);
  assert.deepEqual(stopped[1],stopped[2]);
});

test('fall motion uses actual impact z and x rather than always sliding away from camera', () => {
  const outgoing=bowlingPinDirection({dx:.5,dz:.87},scale);
  const incoming=bowlingPinDirection({dx:.5,dz:-.87},scale);
  near(outgoing.x,incoming.x);
  near(outgoing.z,-incoming.z);
  const top=sampleBowlingPinFall(outgoing,.5,1), back=sampleBowlingPinFall(incoming,.5,1);
  near(top.x,back.x);
  near(top.z,-back.z);
  assert.ok(top.x>0 && top.z<0 && back.z>0);
  // Rotating a +Y pin along its prescribed world axis tilts toward impact.
  near(top.axisX, outgoing.z);
  near(top.axisZ, -outgoing.x);
});

test('an untouched pin starts upright; throughout collapse no point of its silhouette crosses the deck', () => {
  const dir=bowlingPinDirection({dx:-.70,dz:.71},scale);
  const idle=sampleBowlingPinFall(dir,-.1,1);
  near(idle.x,0); near(idle.z,0); near(idle.rise,0); near(idle.angle,0);
  for(let n=0;n<=40;n++){
    const pose=sampleBowlingPinFall(dir,n/40,1);
    // Minimum surface point of a circular section at each profile radius.
    for(const [r,h] of BOWLING_PIN_PROFILE) {
      const y=pose.rise + h*Math.cos(pose.angle) - r*Math.sin(pose.angle);
      assert.ok(y >= -1e-10);
    }
  }
  const resting=sampleBowlingPinFall(dir,1,1);
  assert.ok(resting.angle>1.48 && resting.angle<Math.PI/2);
  near(Math.hypot(resting.x,resting.z),.43);
  near(Math.hypot(...Object.values(bowlingPinDirection({},scale)).slice(0,2)),1);
});
