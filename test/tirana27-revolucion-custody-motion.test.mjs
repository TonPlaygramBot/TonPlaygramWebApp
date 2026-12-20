import assert from 'node:assert/strict';
import test from 'node:test';
import { escortBaton, escortBoot, escortCycle } from '../webapp/src/games/tiranastreets-november/revolucion/custodyMotion.mjs';

test('the escort plants one boot at a time and holds its world position during stance',()=>{
  const boot=(s,side,duck=0)=>escortBoot({y:0},escortCycle(s),side,1,duck);
  const distance=1/escortCycle(.1)*.1;
  for (const side of [-1,1]) {
    const start=side>0 ? 0 : distance*.5;
    const support=boot(start,side);
    for (let k=1;k<=24;k++) {
      const travel=k/48*distance;
      const planted=boot(start+travel,side);
      assert.ok(Math.abs(planted.z-travel-support.z)<1e-8);
      assert.ok(planted.y<1e-8);
      const raised=boot(start+travel,-side);
      if (k===12) {
        assert.ok(raised.y>.07);
        assert.ok(boot(start+travel,-side,1).y>raised.y+.12);
      }
    }
    const repeated=boot(.4+distance,side), initial=boot(.4,side);
    assert.ok(Math.abs(repeated.y-initial.y)+Math.abs(repeated.z-initial.z)<1e-8);
    const stopped=escortBoot({y:.099},.8,side,0,1);
    assert.equal(stopped.y,.099);
    assert.ok(Math.abs(stopped.z)<1e-8);
  }
});

test('one continuous cross-body gesture peaks at the simulation contact beat and stays still in reduced motion',()=>{
  const at=(t,calm=false)=>escortBaton({},t,calm);
  const rest=at(0);
  let previous=rest,peak=0,when=0,passes=0;
  for (let i=1;i<=100;i++) {
    const t=i/100, now=at(t);
    if (now.x<.1 && previous.x>=.1) passes++;
    if (rest.x-now.x>peak) {peak=rest.x-now.x;when=t;}
    for (const axis of ['x','y','z','pitch','yaw','roll','turn']) {
      assert.ok(Math.abs(previous[axis]-now[axis])<.13);
    }
    assert.deepEqual(at(t,true),rest);
    previous=now;
  }
  assert.equal(passes,1);
  assert.equal(when,.56);
  assert.ok(peak>.29);
  assert.ok(at(.3).y-rest.y>.49);
  assert.deepEqual(previous,rest);
});
