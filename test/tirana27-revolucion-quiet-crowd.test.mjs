import assert from 'node:assert/strict';
import test from 'node:test';
import {createCrowd,stepCrowd} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

function gathering(count) {
  const crowd=createCrowd(count,2027,40,1,true);
  const player={x:-1.5,z:-7.6,vx:0,vz:0};
  const frame={mode:'free',player,trucks:[],time:0,focus:{x:0,z:-10},stage:0,
    hazards:[],event:'gather',tension:40};
  return {crowd,frame,player};
}

test('settled marchers give Turi space at the objective and avoid spinning on small steps',()=>{
  for (const count of [30,60,100]) {
    const {crowd,frame,player}=gathering(count);
    const walkers=crowd.agents.filter(a=>a.side>0 && !a.helper);
    let nearest=Infinity, peak=0, shuffles=0, turns=0;
    for (let i=0;i<600;i++) {
      const yaw=walkers.map(a=>a.yaw);
      frame.time+=tick;
      stepCrowd(crowd,frame,tick);
      player.vx=player.vz=0;
      if (i<=120) continue;
      walkers.forEach((a,j)=>{
        const rate=Math.abs(a.yaw-yaw[j])/tick;
        peak=Math.max(peak,rate);
        if (a.vx*a.vx+a.vz*a.vz<.65**2) {
          shuffles++;
          turns+=rate;
        }
        nearest=Math.min(nearest,Math.hypot(player.x-a.x,player.z-a.z));
      });
    }
    assert.ok(nearest>.87,`${count} walkers, minimum ${nearest}`);
    assert.ok(peak<4.21 && turns/shuffles<.42,`${count} walkers, peak ${peak}, mean ${turns/shuffles}`);
  }
});

function isolated() {
  const {crowd,frame,player}=gathering(30);
  const a=crowd.agents.find(a=>a.side>0 && !a.helper);
  Object.assign(a,{x:0,z:-30,offset:0,swayWidth:0,depth:0,pace:2});
  Object.assign(player,{x:0,z:-30.85});
  frame.focus.z=-32.04;
  frame.blockers={duel:{walls:[]}};
  return {crowd,frame,a,player};
}

test('a stationary neighbour backs off smoothly, respects occlusion and resumes at the original slot',()=>{
  for (const situation of ['clear','wall','other floor','hidden','sandbox']) {
    const {crowd,frame,a,player}=isolated();
    if (situation==='wall') frame.blockers.duel.walls.push({
      minX:-2,maxX:2,minY:0,maxY:2,minZ:-30.45,maxZ:-30.44,material:'wall'
    });
    if (situation==='other floor') player.level=1;
    if (situation==='hidden') player.hidden=true;
    if (situation==='sandbox') { frame.mode='sandbox'; frame.focus.z=-31.72; }
    const step=n=>{
      for (let i=0;i<n;i++) {
        const z=a.z;
        frame.time+=tick;
        stepCrowd(crowd,frame,tick);
        assert.ok(Math.abs(a.z-z)<.024);
      }
    };
    step(70);
    assert.equal(player.z,-30.85);
    if (situation==='clear') {
      assert.ok(a.z-player.z>1.10 && Math.abs(a.yaw)<.03);
      player.x=4;
      step(75);
      assert.ok(Math.abs(a.z+30)<.16);
    } else assert.equal(a.z,-30,situation);
  }
});

test('full strides turn through the short arc and replay with identical pause and frame timing',()=>{
  function walk(hz) {
    const {crowd,frame,a,player}=isolated();
    frame.focus.z=-27;
    player.x=4;
    a.yaw=-Math.PI+.01;
    const clock=fixedClock();
    for (let i=0;i<hz;i++) clock(1/hz,dt=>{
      frame.time+=dt;
      stepCrowd(crowd,frame,dt);
      assert.ok(Math.cos(a.yaw)<-.8);
    });
    const paused=structuredClone(a);
    stepCrowd(crowd,frame,0);
    assert.deepEqual(a,paused);
    assert.ok(a.travelling && a.z>-28.6);
    return a;
  }
  const reference=walk(60);
  for (const hz of [30,120]) assert.deepEqual(walk(hz),reference);
});
