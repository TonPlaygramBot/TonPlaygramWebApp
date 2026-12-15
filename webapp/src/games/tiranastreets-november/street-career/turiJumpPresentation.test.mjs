import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {JumpPresentationClock,sampleJumpFoot} from './turiJumpPresentation.mjs';

test('plays authored takeoff, air and landing only from observed ground transitions',()=>{
  const clock=new JumpPresentationClock();
  assert.equal(clock.update(false,-1,.016),null);
  assert.equal(clock.update(true,0,.016),null);
  assert.equal(clock.update(false,5,.016).kind,'takeoff');
  assert.equal(clock.update(false,1,.14).kind,'air');
  assert.equal(clock.update(false,-5,.016).kind,'air');
  assert.equal(clock.update(true,0,.016).kind,'land');
  assert.equal(clock.update(true,0,.26),null);
  clock.reset();
  assert.equal(clock.update(false,-1,.016),null);
});
test('bounded authored offsets interpolate and landing ends at stable stance',()=>{
  const out=new Vector3();
  for(const phase of ['takeoff','air','land'])for(const side of ['left','right'])for(const t of [0,.23,.5,.8,1]){
    assert.equal(sampleJumpFoot(phase,t,side,out),true);
    assert.ok(out.toArray().every(Number.isFinite)&&out.length()<=.400001);
  }
  sampleJumpFoot('land',1,'left',out);
  assert.ok(out.length()<1e-7);
});

test('landing flex follows the observed descent, stays bounded and clears on a second jump',()=>{
  function sample(rate,descent){
    const clock=new JumpPresentationClock(),dt=1/rate;
    clock.update(true,0,dt,0);
    for(let i=0;i<rate/5;i++)clock.update(false,-descent,dt);
    const contact=clock.update(true,0,dt);
    assert.equal(contact.flex,0);
    let pressed;
    for(let i=0;i<rate/10;i++)pressed=clock.update(true,0,dt);
    assert.deepEqual(clock.update(true,0,0),pressed);
    for(let i=0;i<rate/10;i++)clock.update(false,4,dt);
    assert.equal(clock.update(true,0,dt).flex,0);
    assert.equal(clock.update(true,0,.1).flex,0);
    return pressed.weight*pressed.flex;
  }
  const fall=sample(60,6);
  assert.ok(fall>.09&&fall<.115);
  assert.ok(sample(60,4)<fall);
  assert.equal(sample(60,.8),0);
  assert.ok(sample(60,50)<.115);
  for(const rate of [30,120])assert.ok(Math.abs(sample(rate,6)-fall)<1e-6);
});

test('takeoff latches the ground speed, extends before contact and releases a run sooner',()=>{
  const walk=new JumpPresentationClock(),run=new JumpPresentationClock();
  walk.update(true,0,.016,3.1);run.update(true,0,.016,6.2);
  const slower=walk.update(false,5,.06,10),faster=run.update(false,5,.06,0);
  assert.ok(faster.weight>slower.weight && faster.time>slower.time);
  for(const clock of [walk,run]){
    const apex=clock.update(false,0,.22,0);
    assert.equal(apex.extend,0);
    assert.deepEqual(clock.update(false,0,0,0),apex);
    assert.equal(clock.update(false,-5.8,.28,0).extend,1);
    assert.equal(clock.update(true,0,.016,0).time,0);
  }
  assert.equal(run.update(true,0,.18),null);
  assert.equal(walk.update(true,0,.18).kind,'land');
  const stepOff=run.update(false,-.5,.04,8);
  assert.equal(stepOff.kind,'air');
  assert.equal(stepOff.extend,1);
  assert.equal(run.update(true,0,.016),null);
});
