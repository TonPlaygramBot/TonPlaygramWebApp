import test from 'node:test';
import assert from 'node:assert/strict';
import {createGridLaunch} from './gridLaunch.mjs';
import {DriverDynamics} from './driverPose.mjs';
import {createRacer, makeTrack, stepRacer, STEP} from './simulation.mjs';

const gas = {throttle:true};
function roll(launch, hz, pressAt=1, last=0) {
  for(let frame=3*hz;frame>0;frame--){
    const remaining=frame/hz;
    launch.step(remaining,1/hz,remaining<=pressAt&&remaining>last?gas:{});
  }
  return launch;
}

test('pressing on 1 stages one bounded boost on dry or wet at phone render rates',()=>{
  for(const rate of [30,60,120]){
    const launch=roll(createGridLaunch(),rate);
    assert.equal(launch.staged,true);
    assert.equal(launch.take(gas),.38);
    assert.equal(launch.take(gas),0);
    assert.equal(roll(createGridLaunch(),rate).take(gas,true),.24);
  }
});

test('early, very late or released gas keeps the ordinary launch',()=>{
  for(const [early, release] of [[2,0],[.1,0],[1,.2]]){
    assert.equal(roll(createGridLaunch(),60,early,release).take(gas),0);
  }
  const launch=roll(createGridLaunch(),60,2,.5);
  assert.equal(launch.early,false);
  for(let frame=24;frame>0;frame--)launch.step(frame/60,1/60,gas);
  assert.equal(launch.take(gas),.38);
});

test('pause/cancel, brake, reverse, recovery or manual boost cannot carry or stack the assist',()=>{
  const cancelled=roll(createGridLaunch(),60);
  cancelled.cancelHold();
  assert.equal(cancelled.throttle,0);
  assert.equal(cancelled.take(gas),0);
  for(const key of ['brake','reverse','boost','recover']){
    assert.equal(roll(createGridLaunch(),60).take({...gas,[key]:true}),0);
  }
});

test('real race physics uses the extra initial torque without touching the grid, boost meter or speed cap',()=>{
  const track=makeTrack('tirana-kavaja-center');
  const normal=createRacer(track,'normal','Normal',0,false);
  const staged=createRacer(track,'staged','Staged',0,false);
  const launch=roll(createGridLaunch(),60);
  assert.equal(staged.speed,0);
  assert.equal(staged.x,normal.x);
  assert.equal(staged.z,normal.z);
  staged.turbo=launch.take(gas);
  for(let tick=1;tick<=36;tick++){
    stepRacer(normal,gas,track,STEP,tick*STEP,'pro');
    stepRacer(staged,gas,track,STEP,tick*STEP,'pro');
  }
  assert.ok(staged.speed>normal.speed+1);
  assert.ok(staged.speed-normal.speed<5);
  assert.equal(staged.boost,normal.boost);
  assert.equal(staged.turbo,0);
});

test('driver braces smoothly with both hands on the rim; reduced motion keeps pedal contact',()=>{
  const pose=new DriverDynamics(), reduced=new DriverDynamics();
  const stopped={slot:0,steering:0,throttle:0,speed:0};
  pose.sample(stopped,0);
  let last;
  for(let i=1;i<=30;i++)last=pose.sample(stopped,i/60,false,{gridLoad:1,throttle:1});
  assert.ok(last.torsoPitch>.04 && last.torsoPitch<.058);
  assert.ok(last.headPitch<-.025);
  assert.deepEqual(last.arms.l.hand,[.16,.7,.16]);
  assert.deepEqual(last.arms.r.hand,[-.16,.7,.16]);
  assert.equal(last.legs.r.pedal,1);
  const quiet=reduced.sample(stopped,0,true,{gridLoad:1,throttle:1});
  assert.equal(quiet.torsoPitch,0);
  assert.equal(quiet.headPitch,0);
  assert.equal(quiet.legs.r.pedal,1);
});
