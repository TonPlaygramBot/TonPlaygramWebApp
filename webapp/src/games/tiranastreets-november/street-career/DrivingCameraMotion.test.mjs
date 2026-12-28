import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DrivingCameraMotion} from './DrivingCameraMotion.ts';

function turn(fps){
  const rig = new DrivingCameraMotion();
  const car = { x:0,z:0,speed:22,heading:3 };
  for(let frame=0;frame<=fps;frame++){
    car.heading=3+frame/fps;
    if(car.heading>Math.PI)car.heading-=2*Math.PI;
    car.speed=22+5*frame/fps;
    rig.sample('car',car,car.heading,1/fps,.35);
    assert.ok(rig.trail>=0 && rig.trail<=.082);
  }
  return {rig,car};
}
test('chase look anticipates the road and the boom trails smoothly across the angle wrap at 30, 60 and 120 fps',()=>{
  const {rig}=turn(30);
  assert.ok(rig.lead>0 && rig.trail>rig.lead && rig.pitch>0 && rig.extraFov>0);
  for(const fps of [60,120]) for(const name of ['trail','lead','pitch','extraFov'])
    assert.ok(Math.abs(turn(fps).rig[name]-rig[name])<1e-6);
});
test('manual look, pause, zero shake, reverse, stalling, car changes and resets leave no stale turn',()=>{
  const {rig,car}=turn(60);
  const lead=rig.lead;
  rig.sample('car',car,car.heading,0,.35);
  assert.equal(rig.lead,lead);
  rig.sample('car',car,car.heading+Math.PI/2,1/60,.35);
  assert.equal(Math.abs(rig.trail),0);
  for(const change of [{key:'wide'},{x:100},{speed:-10},{dt:.5},{shake:0}]){
    const {rig,car}=turn(60);
    rig.sample(change.key??'car',{...car,...change},car.heading,change.dt??1/60,change.shake??.35);
    assert.equal(Math.abs(rig.lead)+Math.abs(rig.trail),0);
    if(change.shake===0 || change.speed<0)assert.equal(rig.extraFov,0);
    rig.reset();
    assert.equal(rig.pitch+rig.extraFov,0);
  }
});
