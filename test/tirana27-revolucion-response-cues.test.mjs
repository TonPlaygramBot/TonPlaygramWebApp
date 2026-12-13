import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { aimArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { turnCamera } from '../webapp/src/games/tiranastreets-november/revolucion/sessionCamera.mjs';
import { liveContact } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { stepResponse } from '../webapp/src/games/tiranastreets-november/revolucion/playerResponse.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { nextWave, waveNotice } from '../webapp/src/games/tiranastreets-november/revolucion/waveCue.mjs';

function game() { return begin(0,false,preset('free')); }
const idle = { x:0, y:0 };
function fog(gear={},glove=false) {
  const s=game();
  Object.assign(s.equipped,gear);
  s.starMist.glove.taken=glove;
  Object.assign(s.duel.light,{phase:'cloud',x:0,y:.22,z:-.8,age:.1});
  Object.assign(s.session.camera,{kind:'first',arcade:true});
  return s;
}
function track(s,n=60) {
  for(let i=0;i<n;i++) stepResponse(s,tick);
  return [s.feedback.veil,s.session.camera.focusLoad];
}

test('Free Protest separates the veil and focus, while keeping full-gear and bonus coverage',()=>{
  assert.deepEqual(track(fog()),[1,1]);
  assert.deepEqual(track(fog({goggles:true})),[0,1]);
  assert.deepEqual(track(fog({mask:true})),[1,0]);
  assert.deepEqual(track(fog({motorbike:true})),[0,0]);
  assert.deepEqual(track(fog({},true)),[0,0]);
  for(const kind of ['spectator','overview']) {
    const s=fog();
    s.session.camera.kind=kind;
    assert.deepEqual(track(s),[0,0]);
  }
});

test('focus preserves a stationary reticle and screen axes and recovers after leaving the cloud',()=>{
  const s=fog(), c=s.session.camera;
  const initial=c.pitch;
  const early=track(s,10);
  stepResponse(s,0);
  assert.deepEqual(track(s,0),early);
  assert.ok(early.every(v=>v>0 && v<1));
  track(s);
  assert.equal(c.yaw,0);
  assert.equal(c.pitch,initial);
  const other={...c};
  aimArcade(s,.3,.1);
  turnCamera(other,.3,.1);
  assert.deepEqual(other,c);
  assert.ok(c.yaw>0 && c.yaw<.3 && c.pitch>initial && c.pitch<initial+.1);
  const yaw=c.yaw;
  s.player.z=12;
  assert.ok(track(s,2).every(v=>v>0 && v<1));
  assert.deepEqual(track(s),[0,0]);
  aimArcade(s,.3,.1);
  assert.ok(Math.abs(c.yaw-yaw-.3)<1e-8);
  assert.deepEqual(track(game(),0),[0,0]);
});

function gathering() {
  const s=game();
  s.previousTruck='white';
  s.elapsed=15.1;
  s.nextEffect=25;
  s.session.director.event='clash';
  s.session.director.focus.x=2.7;
  Object.assign(s.duel.chorus,{members:[11,12],contacts:1,blocks:1,until:18,id:25});
  return s;
}
test('the crowd cue schedules one advance warning, then follows its fixed lane on the simulation clock',()=>{
  const s=gathering();
  assert.ok(nextWave(s));
  step(s,idle,tick);
  assert.equal(s.hazards.length,1);
  const h=s.hazards[0];
  const truck=s.trucks.find(t=>t.model===h.source && !t.reserveUnit);
  assert.equal(h.x,3);
  assert.equal(truck.water,1);
  assert.equal(nextWave(s),false);
  assert.match(waveNotice(s),/Valë uji · 1.8 s/);
  const notice=waveNotice(s);
  s.session.camera.yaw=Math.PI;
  assert.notEqual(waveNotice(s),notice);
  s.session.director.focus.x=-3;
  const z=h.z;
  for (let i=0;i<132;i++) step(s,idle,tick);
  assert.equal(h.x,3);
  assert.ok(h.z>z);
  assert.equal(waveNotice(s),'');
  assert.ok(truck.water<1);
  assert.equal(s.hazards.filter(a=>a.type==='water').length,1);
});
test('no reactive cue on an empty supply, during a cooldown, outside the gathering or without a group',()=>{
  const s=gathering();
  for(const edit of [
    t=>t.previousTruck='',t=>t.nextEffect=Infinity,t=>t.elapsed=12,
    t=>t.session.director.event='calm',t=>t.session.camera.kind='spectator',
    t=>t.duel.chorus.members=[],t=>t.duel.chorus.blocks=0,t=>t.duel.chorus.until=10
  ]) {
    const t=structuredClone(s);
    edit(t);
    assert.equal(nextWave(t),false);
  }
  s.trucks.forEach(t=>t.water=0);
  step(s,idle,tick);
  assert.equal(s.hazards.length,0);
  assert.equal(waveNotice(s),'');
  assert.equal(nextWave(s),false);
});
test('the same pair shares a bounded tug only after the warning, released by an intervening wall',()=>{
  const s=game(),u=s.session,a=u.crowd.agents[0],c=s.contact;
  Object.assign(s.player,{x:a.x,z:a.z+1.12,vx:0,vz:0});
  u.crowd.metrics.pushedId=a.id;
  liveContact(s,tick);
  u.crowd.metrics.pushedId=-1;
  c.contested=true;
  assert.equal(c.ownerId,a.id);
  assert.equal(c.tug,0);
  for(let i=0;i<100 && c.tug<.3;i++)liveContact(s,tick);
  assert.ok(c.tug>=.3 && c.tug<=1);
  assert.ok(s.player.vz<0);
  const z=(a.z+s.player.z)/2;
  s.duel.walls.push({minX:-9,maxX:9,minZ:z,maxZ:z,minY:0,maxY:2,material:'wall'});
  const vz=s.player.vz;
  liveContact(s,tick);
  assert.equal(c.tug,0);
  assert.equal(s.player.vz,vz);
  assert.equal(c.ownerId,-1);
});
