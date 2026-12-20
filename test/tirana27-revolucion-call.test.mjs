import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { fixedClock } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';

const tap = { x:0, y:0, action:true, actionTap:true };
const idle = { x:0, y:0 };
function circle() {
  const s=begin(0,false,{...preset('free'),district:1});
  step(s,idle,1/60);
  Object.assign(s.player,{...s.session.target,vx:0,vz:0});
  step(s,idle,1/60);
  assert.ok(s.session.near);
  return s;
}

test('a tap holds the meeting point through one call, then the march moves on at any display rate',()=>{
  for(const hz of [30,60,120]) {
    const s=circle(), u=s.session, tick=fixedClock();
    u.director.target.z-=12;
    const start={...u.target};
    let steps=0;
    for(let frame=0;frame<hz*4;frame++) tick(1/hz, dt=>{
      step(s,steps++ ? idle : tap,dt);
      if(steps===50) {
        assert.equal(u.calling,true);
        assert.deepEqual(u.target,start);
      }
    });
    assert.equal(u.rounds,1);
    assert.equal(u.calling,false);
    assert.ok(u.target.z<start.z);
    assert.equal(u.progress,0);
    assert.equal(s.events.filter(e=>e==='objective').length,1);
  }
});

test('a second tap, leaving the ring, camera overview, guard, dodge and travel stop the call without losing earned progress',()=>{
  for (const end of ['tap','move','overview','guard','dodge','walk']) {
    const s=circle(), u=s.session;
    step(s,tap,1/60);
    for(let i=0;i<15;i++) step(s,idle,1/60);
    const earned=u.progress;
    assert.ok(earned>0);
    if (end==='move') s.player.z+=4;
    if (end==='overview') u.camera.kind='overview';
    if (end==='walk') assert.ok(walkOut(s));
    step(s,end==='tap'?tap:{...idle,[end]:true},1/60);
    assert.equal(u.calling,false,end);
    assert.equal(u.progress,earned,end);
    assert.equal(u.rounds,0);
    assert.equal(u.push,false);
  }
});

test('outside taps cannot arm a later call, and contact keeps its own short action',()=>{
  const s=begin(0,false,preset('free'));
  step(s,tap,1/60);
  assert.equal(s.session.calling,false);
  Object.assign(s.player,s.session.target);
  step(s,idle,1/60);
  s.session.crowd.metrics.touching=true;
  step(s,tap,1/60);
  assert.equal(s.session.calling,false);
  assert.equal(s.session.push,true);
  step(s,idle,1/60);
  assert.equal(s.session.action,false);
});
