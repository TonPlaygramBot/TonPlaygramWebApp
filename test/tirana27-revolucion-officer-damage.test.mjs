import assert from 'node:assert/strict';
import test from 'node:test';
import {begin} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {careerKits,finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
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

test('Career distinguishes a covered torso from a side hit relative to the officer facing the player',()=>{
  const {s,v,a}=scene(),d=s.duel;
  const action={id:++d.serial,kind:'chalk',author:-1,targets:[]};
  a.yaw=Math.PI;
  d.shots.push({kind:'chalk',x:a.x+.29,y:1.22,z:a.z+.9,vx:0,vy:0,vz:-66,gravity:0,age:0,life:1,action});
  const armor=v.armor;
  finishArcade(s,tick);
  assert.equal(d.last.material,'body');
  assert.equal(v.contactZone,'arm');
  assert.equal(v.contactSide,-1);
  assert.equal(v.health,88);
  assert.equal(v.armor,armor);
  assert.ok(v.contactSpan>0);
  const base=scene();
  base.shot('chalk',1.2);
  assert.equal(base.v.contactZone,'vest');
  assert.equal(base.v.health,100);
});

function swing(kind,pitch,guard) {
  const match=scene(),{s,v,a}=match,d=s.duel,p=d.player;
  Object.assign(s.player,{x:0,z:-8.85});
  Object.assign(s.session.camera,{yaw:0,pitch});
  finishArcade(s,tick);
  if (guard) Object.assign(v.brain.ward,{active:true,age:.25,hold:.45});
  else v.panelRest=1;
  v.guard=a.shield=guard?1:0;
  p.selected=kind;
  p.ammo[kind]=1;
  p.action={...careerKits[kind],kind,id:++d.serial,author:-1,targets:[],age:.25,
    phase:'wind',spent:false,resolved:false,charge:0,hand:null};
  for (let i=0;i<15 && !d.last;i++) finishArcade(s,tick);
  return match;
}

for (const kind of ['staff','bat']) {
  test(kind+' · the struck surface decides between visor fracture and an ordinary arm reaction',()=>{
    const {s,a,v}=swing(kind,.57,false);
    assert.equal(s.duel.last.head,true);
    assert.equal(a.helmetBroken,true);
    assert.equal(v.contactZone,'helmet');
    assert.equal(v.armor,2);
    assert.equal(s.session.crowd.kit.drops.length,0);
    const arm=swing(kind,0,false);
    assert.equal(arm.v.contactZone,'arm');
    assert.equal(arm.v.health,82);
    assert.ok(!arm.a.helmetBroken && !arm.a.shieldLost);
  });
  test(kind+' · the wrists recoil before one shield drops and the same officer runs to his van',()=>{
    const {s,a,v}=swing(kind,.57,true);
    assert.equal(s.duel.last.result,'blocked');
    assert.ok(v.shieldShock>0 && !a.shieldLost && !a.retiring && !a.helmetBroken);
    const drops=s.session.crowd.kit.drops;
    assert.equal(drops.length,0);
    for (let i=0;i<65;i++) finishArcade(s,tick);
    assert.equal(drops.length,1);
    assert.equal(drops[0].shieldOnly,true);
    assert.ok(a.retiring && a.shieldLost && !a.knockedOut && !a.equipmentDropped);
    assert.deepEqual([a.shield,v.guard,v.shieldShock,v.health,v.armor],[0,0,0,100,20]);
    assert.equal(s.duel.player.ammo[kind],1);
    assert.equal(s.session.crowd.line.retirements.filter(b=>b.id===a.id).length,1);
  });
}
