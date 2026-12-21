import test from 'node:test';
import assert from 'node:assert/strict';
import {bowlingDeliveryPose,BOWLING_CAST_WINDUP_MS as ms} from './bowlingCastMotion.mjs';
test('delivery settles onto exact original physics start at any legal stance',()=>{
 for(const x of [-1.29,0,1.29])assert.deepEqual(bowlingDeliveryPose(ms,x,2.3,.29).ball,[x,.29,2.3]);
});
test('catch, backswing, planted slide and release progress without teleport',()=>{
 const p=f=>bowlingDeliveryPose(f*ms,.5,2.3,.29);
 assert.ok(p(.4).ball[2]>p(0).ball[2]);
 assert.ok(p(.8).ball[2]<p(.4).ball[2]);
 assert.ok(p(.95).planted>.9);
 let prior=p(0).ball;
 for(let i=1;i<=120;i++){
  const next=p(i/120).ball;
  assert.ok(Math.hypot(...next.map((c,k)=>c-prior[k]))<.06);
  prior=next;
 }
});
