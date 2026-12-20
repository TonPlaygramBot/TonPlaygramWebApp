import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCrowd,stepCrowd} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {dressFront,marcherBeat} from '../webapp/src/games/tiranastreets-november/revolucion/crowdRhythm.mjs';
import {sampleStreetPose,streetPose} from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import {tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

function square(count=30) {
  const crowd=createCrowd(count,2027,42,0,true);
  dressFront(crowd);
  const player={x:-1.5,z:-7.6,vx:0,vz:0};
  const frame={mode:'free',player,trucks:[],time:0,focus:{x:0,z:-10},stage:0,
    hazards:[],event:'gather',tension:42};
  function run(ticks=1) {
    for (let i=0;i<ticks;i++) {
      frame.time+=tick;
      stepCrowd(crowd,frame,tick);
    }
  }
  return {crowd,frame,player,run};
}

test('a stationary gathering leaves space for individual steps and pauses between them',()=>{
  for (const size of [30,60,100]) {
    const {crowd,run}=square(size);
    const walkers=crowd.agents.filter(a=>a.side>0);
    run(120);
    let planted=0, tight=0, samples=0, adjustments=0;
    for (let i=0;i<60;i++) {
      run(6);
      for (const a of walkers) {
        const speed=Math.hypot(a.vx,a.vz);
        planted+=speed<.12;
        adjustments+=speed>.2;
        tight+=walkers.some(b=>a!==b && (a.x-b.x)**2+(a.z-b.z)**2<.82**2);
        samples++;
      }
    }
    assert.ok(planted/samples>.6 && adjustments/samples>.025);
    assert.ok(tight/samples<.05);
  }
});

test('officers backstep on small adjustments and turn gradually on longer walks',()=>{
  const {crowd,frame,run}=square();
  const a=crowd.agents[0];
  Object.assign(a,{x:0,z:-32,vz:-.67,depth:0,offset:0,postX:0,postDepth:0,swayWidth:0});
  frame.focus.z=-30.33;
  run(20);
  assert.ok(a.z<-32 && Math.cos(a.yaw)<-.99 && !a.travelling);
  frame.focus.z=-41;
  for (let i=0;i<90;i++) {
    const heading=a.yaw;
    run();
    assert.ok(Math.abs(a.yaw-heading)<=4.201*tick);
  }
  assert.ok(a.travelling && Math.cos(a.yaw)>.94);
});

test('a nearby call draws a glance, a nod and staggered answers only on the open side',()=>{
  const {crowd,frame,player,run}=square();
  const [near,far,blocked]=crowd.agents.filter(a=>a.side>0);
  frame.event='calm';
  frame.action=true;
  frame.focus.z=-32.25;
  Object.assign(player,{x:0,z:-29.9});
  frame.blockers={duel:{walls:[{minX:-1,maxX:-1,minY:0,maxY:2,minZ:-31,maxZ:-28,material:'wall'}]}};
  for (const [a,x] of [[near,1.3],[far,4.1],[blocked,-2]]) {
    Object.assign(a,{x,z:-28.9,offset:x/1.04,depth:0,swayWidth:0,phase:1});
  }
  run();
  assert.ok(near.answerAt>.2 && far.answerAt>near.answerAt+.15);
  assert.equal(blocked.answerAt,-1);
  const sample=calm=>sampleStreetPose(streetPose(),near,crowd.agents,null,frame.time,tick,calm);
  run(14);
  assert.ok(sample(false).glance>.06 && !near.chanting);
  run(12);
  assert.ok(near.chanting && !far.chanting && !blocked.chanting);
  assert.ok(sample(false).nod>.11 && marcherBeat(near,frame.time,false)>.9);
  assert.equal(sample(true).nod,0);
  assert.equal(sample(true).glance,0);
  const paused=structuredClone(crowd);
  stepCrowd(crowd,frame,0);
  assert.deepEqual(crowd,paused);
  run(12);
  assert.ok(far.chanting && !blocked.chanting);
  frame.action=false;
  run();
  assert.equal(near.answerAt,-1);
  assert.equal(marcherBeat(near,frame.time,false),0);
});

test('rear ranks alternate raised hands and rest without interrupting care or reduced motion',()=>{
  const {crowd}=square(100);
  const rear=crowd.agents.filter(a=>a.side>0 && !a.part);
  for (const a of rear) a.state='chant';
  const raised=rear.filter(a=>marcherBeat(a,0,false)>.5);
  assert.ok(raised.length>0 && raised.length<rear.length);
  for (const a of raised) {
    assert.ok(marcherBeat(a,2.4,false)<.25);
    assert.equal(marcherBeat(a,0,true),marcherBeat(a,2.4,true));
    a.injury=1;
    assert.equal(marcherBeat(a,0,false),0);
  }
});

test('a group cue changes only the front slots and an old cue cannot keep the line moving',()=>{
  function slots(until) {
    const {crowd,frame,run}=square();
    frame.time=10;
    frame.blockers={duel:{engaged:true,chorus:{until,contacts:0},walls:[]}};
    const walkers=crowd.agents.filter(a=>a.side>0 && !a.helper);
    const front=walkers.find(a=>a.depth<1.1);
    const rear=walkers.find(a=>a.depth>=1.1);
    run();
    return [front.goal.x,rear.goal.x];
  }
  const idle=slots(0), active=slots(11);
  assert.notEqual(active[0],idle[0]);
  assert.equal(active[1],idle[1]);
  assert.deepEqual(slots(9),active);
  assert.deepEqual(slots(6),idle);
});
