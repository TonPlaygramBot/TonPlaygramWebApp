import test from 'node:test';
import assert from 'node:assert/strict';
import {ensembleYaw,joinWeight} from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import {sampleRig,visibleStride} from '../webapp/src/games/tiranastreets-november/revolucion/castTiming.mjs';
import {marcherGait,stepMarcherGait} from '../webapp/src/games/tiranastreets-november/revolucion/marcherGait.mjs';
import {officerMotion,stepOfficerMotion} from '../webapp/src/games/tiranastreets-november/revolucion/officerMotion.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

for (const police of [false,true]) {
  test((police ? 'patrol' : 'marcher')+' keeps the supporting step into a slip, holds it on pause and recovers once',()=>{
    function replay(hz) {
      const gait=police ? officerMotion(4,0,0) : marcherGait(4,0,0);
      const a={id:4,x:0,z:0,yaw:0,vx:0,vz:-3.4,slipAge:-1,state:'walk',
        ...(police ? {motion:gait} : {gait})};
      const advance=dt=>police ? stepOfficerMotion(a,null,dt) : stepMarcherGait(a,dt);
      const clock=fixedClock(), weights=[];
      let i=0, phase=0, stride=0;
      for (let frame=0;frame<hz*2;frame++) clock(1/hz,dt=>{
        if (i===60) {
          phase=gait.cycle;
          stride=gait.stride;
          assert.ok(stride>.99);
        }
        if (i>=60) a.slipAge=(i-60)*dt;
        if (i>=84) { a.slipAge=-1; a.state='recover'; }
        a.z+=a.vz*dt;
        advance(dt);
        if (i>=60) {
          weights.push(visibleStride(gait,false));
          assert.equal(gait.stride,0);
          assert.equal(gait.cycle,phase);
          assert.equal(visibleStride(gait,true),0);
          if (i===60) {
            assert.equal(weights[0],stride);
            assert.ok(gait.lastRun>.97);
            const before=structuredClone(gait);
            advance(0);
            assert.deepEqual(gait,before);
          }
        }
        i++;
      });
      assert.ok(Math.abs(weights[6]-.5*stride)<1e-6);
      assert.ok(weights.slice(13).every(w=>w===0));
      a.state='walk';
      a.z+=a.vz*tick;
      advance(tick);
      assert.equal(gait.landing,0);
      assert.ok(visibleStride(gait,false)>0 && visibleStride(gait,false)<.4);
      a.x+=15;
      advance(tick);
      assert.equal(visibleStride(gait,false),0);
      return weights;
    }
    const reference=replay(60);
    for (const hz of [24,50,90,120]) assert.deepEqual(replay(hz),reference);
  });
}

test('a slow patrol takes short steps instead of gliding through a full stride',()=>{
  const m=officerMotion(4,0,0);
  const a={id:4,x:0,z:0,yaw:Math.PI,vx:0,vz:.55,motion:m};
  for (let i=0;i<120;i++) {
    a.z+=tick*a.vz;
    stepOfficerMotion(a,null,tick);
  }
  const from=m.cycle;
  for (let i=0;i<24;i++) {
    a.z+=tick*a.vz;
    stepOfficerMotion(a,null,tick);
  }
  assert.ok(Math.abs(m.stride-.5)<.001);
  const travelled=(1+m.cycle-from)%1*(1.18+.13*m.offset)*m.stride;
  assert.ok(Math.abs(travelled-24*tick*a.vz)<.001);
});

test('medium and far rigs preserve fractional sample time and never invent a delta on reassignment',()=>{
  for (const hz of [30,40,50,60,90,120]) for (const rate of [15,30]) {
    const entry={credit:0,elapsed:0,fresh:true};
    const interval=1/rate;
    assert.ok(sampleRig(entry,0,interval,false));
    assert.equal(entry.elapsed,0);
    let count=0, total=0;
    for (let i=0;i<hz*2;i++) if (sampleRig(entry,1/hz,interval,false)) {
      count++;
      total+=entry.elapsed;
      entry.elapsed=0;
    }
    assert.equal(count,2*rate);
    assert.ok(Math.abs(total-2)<1e-8);
    assert.ok(sampleRig(entry,.001,interval,true));
    assert.equal(entry.elapsed,.001);
  }
});

test('the torso follows the hands through recovery across the angle seam, except while braced',()=>{
  const action={age:0,wind:.25,active:.25,follow:.25,recovery:.5};
  const a={yaw:Math.PI-.4,duel:{facing:Math.PI-.6,action}};
  assert.equal(ensembleYaw(a),a.yaw);
  action.age=.25;
  assert.ok(Math.abs(ensembleYaw(a)-a.yaw-1)<1e-8);
  for (let i=0;i<=30;i++) {
    action.age=.75+i*tick;
    assert.ok(Math.abs(ensembleYaw(a)-a.yaw-joinWeight(action))<1e-8);
  }
  assert.equal(ensembleYaw(a),a.yaw);
  a.unit='fnsh';
  a.duel.guard=1;
  assert.ok(Math.abs(ensembleYaw(a)-a.yaw-1)<1e-8);
});
