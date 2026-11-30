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
