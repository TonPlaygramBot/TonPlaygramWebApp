import assert from 'node:assert/strict';
import test from 'node:test';
import {begin} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {pressureOfficer,recoverOfficer} from '../webapp/src/games/tiranastreets-november/revolucion/officerCondition.mjs';
import {stepOfficerFire} from '../webapp/src/games/tiranastreets-november/revolucion/officerFire.mjs';
import {openContact} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';

function scene() {
  const s=begin(0,false,{...preset('free'),career:true,count:30});
  const d=s.duel, [a,h]=d.actors;
  for (const actor of d.actors) actor.visible=actor===a;
  Object.assign(a,{x:0,z:-10,yaw:Math.PI,resolve:100});
  d.engaged=true;
  // As in the existing evacuation tests, feed a single travelling segment
  // to the real sweep, shield, equipment and injury paths.
  function shot(kind,y=1.64) {
    const action={id:++d.serial,kind,author:-1,targets:[]};
    d.shots.push({kind,x:0,y,z:-9.1,vx:0,vy:0,vz:-65,gravity:0,age:0,life:1,action});
    finishArcade(s,tick);
    return d.last;
  }
  return {s,a,h,v:a.duel,shot};
}

for (const kind of ['chalk','ink']) {
  test(kind+' · immediate upper contact shares one armour debit and one rescue in Career',()=>{
    const {s,a,v,shot}=scene();
    const hit=shot(kind);
    assert.equal(hit.head,true);
    assert.equal(hit.points,16);
    assert.deepEqual([v.armor,v.health],[0,84]);
    assert.ok(a.knockedOut && a.equipmentDropped && v.fall);
    assert.equal(a.condition.kind,'dazed');
    const rescue=a.extraction;
    shot(kind,.4);
    assert.deepEqual([v.health,a.extraction],[84,rescue]);
    assert.equal(s.duel.score,1);
    const body=scene();
    assert.equal(body.shot(kind,1.2).points,0);
    assert.deepEqual([body.v.armor,body.v.health],[8,100]);
    const panel=scene();
    finishArcade(panel.s,tick);
    Object.assign(panel.v.brain.ward,{active:true,age:.25,hold:.45});
    panel.v.guard=panel.a.shield=1;
    assert.equal(panel.shot(kind).result,'blocked');
    assert.deepEqual([panel.v.armor,panel.v.health,panel.a.knockedOut],[20,100,0]);
  });
}

const flare=id=>({id,kind:'flare',author:-1});

test('an uninterrupted fire wears armour and health once at three simulated seconds, even after another burst',()=>{
  for (const hz of [30,60,120]) {
    const {a,s,v,shot}=scene(), clock=fixedClock();
    assert.equal(shot('flare',1).result,'hit');
    assert.ok(v.flareCue);
    let frames=0;
    for (let i=0;i<hz*6;i++) clock(1/hz,dt=>{
      if (frames===100) pressureOfficer(s,a,flare(2),false);
      recoverOfficer(a,dt);
      frames++;
      const expected=frames<180 ? [20,100] : [0,84];
      assert.deepEqual([v.armor,v.health],expected);
    });
    assert.equal(frames,360);
  }
});

test('extinguishing in time prevents the burn cost and a later fire starts a fresh clock',()=>{
  const {s,a,h,v,shot}=scene();
  shot('flare',1);
  Object.assign(h,{visible:true,x:0,z:-8,yaw:0});
  let spraying=false;
  for (let i=0;i<180;i++) {
    stepOfficerFire(s.session.crowd,{blockers:s},tick,openContact);
    if (h.extinguishing?.spray) spraying=true;
    recoverOfficer(a,tick);
  }
  assert.ok(spraying && !v.flareCue && v.withdraw>0);
  recoverOfficer(a,v.withdraw);
  recoverOfficer(a,v.rejoin);
  assert.deepEqual([v.armor,v.health],[20,100]);
  assert.ok(pressureOfficer(s,a,flare(2),false));
  recoverOfficer(a,2.99);
  recoverOfficer(a,0);
  assert.deepEqual([v.armor,v.health],[20,100]);
  recoverOfficer(a,1.5);
  assert.deepEqual([v.armor,v.health],[0,84]);
});

test('shield and treatment immunity prevent the delayed debit, and low health stays recoverable',()=>{
  const {s,a,v}=scene();
  assert.equal(pressureOfficer(s,a,flare(1),true),false);
  assert.equal(v.flareCue,0);
  pressureOfficer(s,a,flare(2),false);
  a.immune=4;
  recoverOfficer(a,3);
  a.immune=0;
  recoverOfficer(a,1);
  assert.deepEqual([v.armor,v.health],[20,100]);
  const weak=scene();
  weak.v.health=5;
  pressureOfficer(weak.s,weak.a,flare(1),false);
  recoverOfficer(weak.a,3);
  assert.equal(weak.v.health,1);
});
