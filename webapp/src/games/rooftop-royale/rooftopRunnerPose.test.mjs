import test from 'node:test';
import assert from 'node:assert/strict';
import {RUNNER_SCALE,runnerFoot,runnerPose,solveRunnerKnee} from './rooftopRunnerPose.mjs';
test('full-speed planted ankle keeps the same world Z and ground height as the runner advances',()=>{
  for(const side of [0,1]){
    const start=side?RUNNER_SCALE.stride*.5:0;
    const contacts=Array.from({length:10},(_,i)=>start+i*.085).map(distance=>({distance,...runnerFoot(distance,side)}));
    assert.ok(contacts.every(c=>c.planted&&c.y===RUNNER_SCALE.ankle));
    assert.ok(Math.max(...contacts.map(c=>c.distance+c.z))-Math.min(...contacts.map(c=>c.distance+c.z))<1e-10);
  }
});
test('two-bone cosmetic knee hits the requested reachable ankle without backward knee bend',()=>{
  const hip=.86,{femur,tibia}=RUNNER_SCALE;
  for(const [y,z] of [[.107,.43],[.107,-.43],[.43,.22]]){
    const {thigh,knee}=solveRunnerKnee(hip,y,z);
    const finalY=hip-femur*Math.cos(thigh)-tibia*Math.cos(thigh+knee);
    const finalZ=-femur*Math.sin(thigh)-tibia*Math.sin(thigh+knee);
    assert.ok(Math.abs(finalY-y)<1e-9);assert.ok(Math.abs(finalZ-z)<1e-9);assert.ok(knee>=0);
  }
});
test('takeoff and landing pose improve articulation without mutating runner state',()=>{
  const runner=Object.freeze({vx:0,vz:8.65,vy:0,z:17.5,grounded:true});
  const flat=runnerPose(runner),anticipating=runnerPose(runner,{edge:.35});
  assert.ok(anticipating.hipY<flat.hipY&&anticipating.lean>flat.lean);
  const landing=runnerPose(runner,{landingCompression:.13});
  assert.ok(landing.hipY<flat.hipY-.12);
  const air=runnerPose({...runner,grounded:false});
  assert.equal(air.legs.filter(v=>v.planted).length,0);
  assert.ok(air.legs.every(v=>v.knee>0));assert.equal(runner.z,17.5);
});
