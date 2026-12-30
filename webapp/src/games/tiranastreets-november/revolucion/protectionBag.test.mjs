import test from 'node:test';
import assert from 'node:assert/strict';
import { CareerKitSimulation } from '../street-career/city/careerKitSimulation.mjs';
import { CareerMarch } from '../street-career/city/careerMarch.mjs';
import { districts, toWorld } from './cityWalk.mjs';
import { tick } from './fixedClock.mjs';

function join(bag,district) {
  const m=new CareerMarch({district,serial:100+district,phase:'riot'},30);
  const yaw=districts[district].yaw;
  const at=local=>toWorld(district,local);
  assert.ok(m.join(at({x:0,z:-4}),yaw,0));
  bag.join(m);
  const collect=id=>{
    const s=m.state;
    const item=id==='gloves' ? s.starMist.glove : s.gearPickups.find(p=>p.id===id);
    assert.equal(item.taken,false);
    m.play(tick,at(item),{x:0,y:0,yaw,pitch:0},false);
    assert.ok(item.taken,id);
  };
  return {m,s:m.state,collect};
}

test('protection HUD measures local metres and updates bearings when turning or changing the selected kit',()=>{
  const bag=new CareerKitSimulation();
  const {m,s,collect}=join(bag,1);
  assert.deepEqual(m.protection(),{mask:'↖6m',goggles:'↗8m',gloves:'↘4m'});
  const yaw=districts[1].yaw;
  m.face(yaw-Math.PI/2,0);
  assert.deepEqual(m.protection(),{mask:'↙6m',goggles:'↖8m',gloves:'↗4m'});
  assert.ok(m.select('ink'));
  collect('gloves');
  assert.equal(m.protection().gloves,'✓');
  assert.equal(m.kit,'ink');
  assert.equal(s.duel.player.selected,'ink');
  assert.notEqual(m.protection().mask,'✓');
  assert.notEqual(m.protection().goggles,'✓');
});

test('picked up protection travels through both manual and automatic district exits without medical timers',()=>{
  for (const manual of [true,false]) {
    const bag=new CareerKitSimulation();
    assert.ok(bag.select('ink'));
    const {m,s,collect}=join(bag,1);
    collect('gloves');
    collect('mask');
    collect('goggles');
    const protectedHUD={mask:'✓',goggles:'✓',gloves:'✓'};
    assert.deepEqual(m.protection(),protectedHUD);
    s.session.field.player.exposure=.7;
    s.duel.player.ammo.ink--;
    m.pause();
    if (manual) bag.leave(m);
    m.leave();
    if (!manual) bag.leave(m);
    assert.deepEqual(bag.protection,{mask:true,goggles:true,motorbike:false,gloves:true});
    const next=join(bag,4);
    assert.deepEqual(next.m.protection(),protectedHUD);
    assert.ok(next.s.starMist.glove.taken);
    assert.equal(next.s.session.field.player.exposure,0);
    assert.equal(next.s.duel.player.ammo,bag.ammo);
    assert.equal(next.m.kit,'ink');
    for (const p of next.s.gearPickups) assert.equal(p.taken,['mask','goggles'].includes(p.id));
    assert.notEqual(join(new CareerKitSimulation(),4).m.protection().gloves,'✓');
  }
});

test('motorbike headgear carries eye and breathing bonuses without giving gloves or collecting separate gear',()=>{
  const bag=new CareerKitSimulation();
  const {m,collect}=join(bag,2);
  collect('motorbike');
  bag.leave(m);
  m.leave();
  const next=join(bag,6);
  const hud=next.m.protection();
  assert.equal(hud.mask,'✓');
  assert.equal(hud.goggles,'✓');
  assert.notEqual(hud.gloves,'✓');
  for (const p of next.s.gearPickups) assert.equal(p.taken,p.id==='motorbike');
});

test('carried gloves catch a live capsule in the next district while an uncollected pair cannot',()=>{
  for (const take of [false,true]) {
    const bag=new CareerKitSimulation();
    const first=join(bag,2);
    if (take) first.collect('gloves');
    first.m.leave();
    bag.leave(first.m);
    const {m,s}=join(bag,1);
    Object.assign(s.duel.light,{phase:'cloud',x:0,y:.22,z:-4.55,age:.5});
    m.play(tick,toWorld(1,{x:0,z:-4}),{x:0,y:0,yaw:districts[1].yaw,pitch:0},false);
    assert.equal(s.duel.light.phase,take?'held':'cloud');
    assert.equal(s.duel.player.gloveBusy,take);
    assert.equal(m.protection().gloves==='✓',take);
  }
});
