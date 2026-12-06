import test from 'node:test';
import assert from 'node:assert/strict';
import { jumpRamps, rampDeckHeight, resetJump, stepJumps } from '../webapp/src/games/kartroyale/jumpRamps.mjs';
import { roadBumps, roadHeight, stepSuspension } from '../webapp/src/games/kartroyale/roadFeel.mjs';

const track={roadFeelVersion:1,length:2400,width:12,points:[
  {x:0,z:0,width:12},{x:0,z:600,width:12},
  {x:600,z:600,width:12},{x:600,z:0,width:12}
]};
const at=(feature,along,across=0)=>({
  x:feature.x+Math.sin(feature.yaw)*along+Math.cos(feature.yaw)*across,
  z:feature.z+Math.cos(feature.yaw)*along-Math.sin(feature.yaw)*across
});
const racer=(feature,along,speed,across=0)=>{
  const r={...at(feature,along,across),speed,yaw:feature.yaw,velocityYaw:feature.yaw,yawRate:1};
  resetJump(r,track);
  return r;
};
function go(r, feature, along, across=0, time=1){
  const {x,z}=r;
  Object.assign(r,at(feature,along,across));
  stepJumps(r,track,1/60,time,x,z);
}
const ramp=jumpRamps(track)[0];
const bump=roadBumps(track).find(b=>!b.corner);
assert.ok(ramp&&bump,'fixture must have a generated ramp and a non-corner hump');

test('deck eases out of the road and geometry reaches the authored lip',()=>{
  const h=ramp.length/2;
  assert.equal(rampDeckHeight(ramp,-h),0);
  assert.equal(rampDeckHeight(ramp,h),ramp.height);
  const delta=.01;
  assert.ok(rampDeckHeight(ramp,-h+delta)/delta<.005);
  const r=racer(ramp,-h-.1,6);
  go(r,ramp,-h+.1);
  assert.ok(Math.abs(r.jumpHeight-rampDeckHeight(ramp,-h+.1))<1e-9);
  assert.equal(r.airborne,false);
});

test('centered ramp lip awards boost once, then lands with damped yaw',()=>{
  const h=ramp.length/2,r=racer(ramp,h-.1,30);
  go(r,ramp,h+.1);
  assert.equal(r.airborne,true);
  assert.equal(r.boostEvent,1);
  assert.equal(r.boost,18);
  let peak=r.jumpHeight;
  for(let tick=1;tick<=180&&r.airborne;tick++){
    go(r,ramp,h+.1+tick*.5,0,1+tick/60);
    peak=Math.max(peak,r.jumpHeight);
  }
  assert.ok(peak>ramp.height);
  assert.equal(r.airborne,false);
  assert.equal(r.jumpHeight,0);
  assert.ok(r.landingImpact>0 && r.yawRate<1);
  assert.equal(r.boostEvent,1);
});

test('edge sweep cannot get jump credit by entering deck width after the lip',()=>{
  const h=ramp.length/2,r=racer(ramp,h-.1,30,ramp.width/2+.2);
  go(r,ramp,h+.4,ramp.width/2-.22);
  assert.equal(r.airborne,false);
  assert.equal(r.boostEvent,undefined);
});

test('slow ramp crossing rolls over the lip and lands without a boost',()=>{
  const h=ramp.length/2,r=racer(ramp,h-.1,5);
  go(r,ramp,h+.1);
  assert.equal(r.airborne,true);
  assert.ok(r.jumpHeight>=ramp.height-.001);
  assert.equal(r.boostEvent,undefined);
  for(let tick=1;tick<=120;tick++)go(r,ramp,h+.1+tick/12,0,1+tick/60);
  assert.equal(r.airborne,false);
  assert.equal(r.jumpHeight,0);
  assert.ok(Math.abs(r.jumpPitch)<.01);
});

test('shoulder has zero-height join; ordinary crossing stays planted, fast one hops only',()=>{
  const edge=bump.width/2;
  const height=(x)=>{const p=at(bump,0,x);return roadHeight([bump],p.x,p.z)};
  assert.equal(height(edge+.001),0);
  assert.ok(height(edge-.001)<.0001);
  assert.ok(height(edge-.30)>height(edge-.15));
  const ordinary=racer(bump,-.1,12);
  go(ordinary,bump,.1);
  stepSuspension(ordinary,track,1/60);
  assert.equal(ordinary.airborne,false);
  assert.ok(ordinary.suspension.grip>0&&ordinary.suspension.grip<=1);
  const fast=racer(bump,-.1,32);
  go(fast,bump,.1);
  assert.equal(fast.airborne,true);
  assert.ok(fast.jumpVelocity<=2.2);
  assert.equal(fast.boostEvent,undefined);
});
