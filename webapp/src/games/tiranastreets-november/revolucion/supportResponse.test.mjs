import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from './campaign.mjs';
import { commandArcade, prepareArcade, finishArcade } from './arcade.mjs';
import { preset } from './session.mjs';
import { regroupDuration } from './supportLine.mjs';
import { tick } from './fixedClock.mjs';
import { stepSupportKart } from './supportKart.mjs';
import { stepLight } from './mistLight.mjs';
import { nearbyWave, scheduleWater } from './waveCue.mjs';

// Keep the real district, vehicles, clock, projectile sweep and field roster.
// Isolate one lane by hiding the actors outside this exchange.
function street(career=true) {
  const s=begin(0,false,{...preset('free'),career,count:30});
  const people=s.duel.actors;
  for (const p of [...people,...s.session.field.press.crew]) p.hidden=true;
  const officer=Object.assign(people.find(a=>a.unit==='fnsh'),{x:0,z:-12,hidden:false});
  const [right,left]=people.filter(a=>a.faction==='marcher' && !a.helper);
  Object.assign(s.player,{x:0,z:-4});
  Object.assign(s.session.camera,{yaw:0,pitch:0});
  return {s,officer,right,left,l:s.duel.light};
}

function contact(s,author,target,overrides={}) {
  s.duel.effects.push({kind:'chalk',age:.2,time:s.elapsed-.2,author:author.id,target:target.id,
    result:'blocked',attackOrigin:{x:author.x,z:author.z},...overrides});
}

function run(s,n) {
  for (let i=0;i<n;i++) {
    s.elapsed+=tick;
    stepLight(s,{},tick);
    stepSupportKart(s,tick);
    for (const e of s.duel.effects) e.age+=tick;
  }
}

test('Career drone marks a real throw at release and a staff strike at contact, with one warning and a fixed landing',()=>{
  for (const kind of ['chalk','staff']) {
    const {s,l,officer}=street();
    l.source='fnsh';
    if (kind==='staff') {
      officer.z=-5.2;
      s.duel.player.ammo.staff=1;
    }
    for (const cmd of [{type:'select',kind},{type:'down'},{type:'up'}]) commandArcade(s,cmd);
    for (let i=0;i<90 && !l.response;i++) {
      s.elapsed+=tick;
      prepareArcade(s,{x:0,y:0},tick);
      finishArcade(s,tick);
      stepLight(s,{},tick);
      if (s.duel.shots.length) s.player.x=2;
    }
    const hit=s.duel.effects.find(e=>e.author===-1);
    assert.equal(hit.kind,kind);
    assert.equal(hit.target,officer.id);
    assert.deepEqual(hit.attackOrigin,{x:0,z:-4});
    assert.equal(l.phase,'idle');
    if (kind==='chalk') assert.equal(s.player.x,2);
    for (let i=0;i<240 && l.phase==='idle';i++) {
      s.elapsed+=tick;
      finishArcade(s,tick);
      stepLight(s,{},tick);
    }
    assert.equal(l.phase,'signal');
    assert.equal(l.source,'drone');
    assert.equal(l.chime.kind,'starDrone');
    assert.ok(s.elapsed>=3.7);
    s.player.x=-3;
    for (let i=0;i<48;i++) stepLight(s,{},tick);
    assert.equal(l.phase,'arrive');
    assert.equal(l.payload,'triple');
    assert.deepEqual([l.toX,l.toZ],[0,-4]);
  }
});

test('finished marcher attacks remain visible to both Career quads and the nearest available water cannon',()=>{
  const {s,l,right,left,officer}=street();
  Object.assign(right,{hidden:false,x:4.29,z:-6});
  Object.assign(left,{hidden:false,x:-4.5,z:-6});
  contact(s,left,officer);
  contact(s,right,officer);
  assert.ok([left.x,right.x].includes(nearbyWave(s).x));
  run(s,1);
  const [gas,rubber]=s.session.field.supportKarts;
  assert.equal(gas.targetId,left.id);
  assert.equal(rubber.targetId,right.id);
  assert.equal(l.response.x,right.x);
  run(s,47);
  assert.equal(l.source,'kart');
  assert.equal(l.phase,'arrive');
  assert.equal(l.response,null);
  assert.ok(rubber.round.active);
  assert.ok(gas.cooldown>10 && rubber.cooldown>5);
});

test('advancing Career police receive cover, then retreat cancels warnings without manufacturing new support',()=>{
  const {s,l,right,left}=street();
  const line=s.session.crowd.line;
  Object.assign(right,{hidden:false,x:4.29,z:-6});
  assert.equal(nearbyWave(s),undefined);
  line.advance=-1;
  // stepLine flags all front rows as retreating on the first push tick.
  Object.assign(right,{retreating:true,dispersing:true});
  line.regroup=regroupDuration-1;
  assert.equal(nearbyWave(s),undefined);
  line.regroup=regroupDuration-tick;
  const aim=nearbyWave(s);
  assert.equal(aim.x,right.x);
  scheduleWater(s,aim.truck,false,aim);
  Object.assign(left,{hidden:false,x:-4.5,z:-6,chanting:true});
  Object.assign(right,{retreating:false,dispersing:false,surge:1});
  run(s,1);
  const [gas,rubber]=s.session.field.supportKarts;
  assert.equal(gas.targetId,left.id);
  assert.equal(rubber.targetId,right.id);
  line.advance=1;
  step(s,{x:0,y:0},tick);
  assert.ok(!s.hazards.some(h=>h.type==='water'));
  assert.equal(gas.targetId,null);
  assert.equal(rubber.targetId,null);
  assert.equal(l.phase,'idle');
  assert.equal(nearbyWave(s),undefined);
});

test('the drone ignores false reports, locks one Career patch during the warning and stands down on retreat',()=>{
  for (const career of [true,false]) {
    const {s,right,l,officer}=street(career);
    Object.assign(right,{hidden:false,x:4.29,z:-6});
    for (const change of [{age:.66},{result:'miss'},{kind:'bloom'},{variant:'feint'},{target:right.id}])
      contact(s,right,officer,change);
    run(s,1);
    assert.equal(l.response,null);
    const pair=s.session.field.supportKarts;
    assert.ok(pair.every(k=>k.targetId===null));
    contact(s,right,officer);
    l.age=8.21;
    run(s,1);
    assert.equal(l.phase,'signal');
    if (!career) {
      assert.equal(l.response,null);
      assert.ok(pair.every(k=>k.targetId===null));
      continue;
    }
    assert.equal(l.response.x,right.x);
    right.x=2;
    run(s,2);
    assert.equal(l.response.x,4.29);
    s.session.crowd.line.time=5;
    run(s,120);
    assert.equal(l.response,null);
    assert.equal(l.phase,'idle');
    assert.ok(pair.every(k=>k.targetId===null));
  }
});
