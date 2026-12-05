import test from 'node:test';
import assert from 'node:assert/strict';
import {createOpenSprintDriver,createOpenSprintSampler} from './openSprintDrive.mjs';
import {makeTrack,createRacer} from './legacySimulation.mjs';
import {createDrivingWorld} from './freeRoamCore.mjs';
import {buildAliDemiAstirSprint} from './aliDemiAstirSprint.mjs';
import {WORLD} from './racingWorld.mjs';

const edge=(a,b,width=8)=>({a,b,width,length:Math.hypot(b[0]-a[0],b[1]-a[1])});
const straight={path:[edge([0,0],[0,100])],minWidth:8};
const world=()=>({move(){},recover(){}});
test('open sampler clamps endpoint and rejects disconnected geometry',()=>{
 const first=[0,0],last=[25,100];
 const sampler=createOpenSprintSampler({path:[edge(first,[0,100]),edge([0,100],last,6)]});
 assert.equal(sampler.length,125);
 assert.deepEqual([sampler.sample(-1).x,sampler.sample(-1).z],first);
 assert.deepEqual([sampler.sample(9e5).x,sampler.sample(9e5).z],last);
 assert.equal(sampler.sample(100).width,6);
 assert.equal(sampler.sample(90).index,0);
 assert.throws(()=>createOpenSprintSampler({path:[edge(first,[0,10]),edge([25,10],last)]}));
});
test('pedal input drives fixed step through one open finish; never grants laps',()=>{
 const driver=createOpenSprintDriver(straight,world(),{gateSpacing:25});
 assert.equal(driver.racer.z,0);
 for(let n=0;n<900&&!driver.timing.finished;n++)driver.step({throttle:true});
 assert.equal(driver.timing.nextGate,4);
 assert.equal(driver.timing.finished,true);
 assert.equal(driver.racer.lap,0);
 assert.equal(driver.racer.speed,0);
 assert.ok(driver.timing.finishTime>3 && driver.timing.finishTime<15);
 const finish=driver.timing;
 assert.deepEqual(driver.step({throttle:true}),finish);
});
test('recovery across the next gate is not credited',()=>{
 const driver=createOpenSprintDriver(straight,{move(){},recover(r){r.z=26;}},{gateSpacing:25});
 driver.racer.z=24;
 assert.equal(driver.step({recover:true}).nextGate,0);
});
test('legacy racer remains on closed-loop rear grid without explicit launch pose',()=>{
 const track=makeTrack();
 const racer=createRacer(track,'legacy','Legacy');
 assert.ok(racer.index>track.points.length-20);
 assert.ok(racer.progress<0);
});
test('both exact mapped starts remain clear under real city collisions',()=>{
 const event=buildAliDemiAstirSprint();
 const collisions=createDrivingWorld(WORLD);
 for(const course of Object.values(event.routes)){
  const driver=createOpenSprintDriver(course,collisions);
  assert.deepEqual([driver.racer.x,driver.racer.z],event.start);
  const finish=driver.sampler.sample(1e6);
  assert.equal(finish.x,event.finish[0]);
  assert.equal(finish.z,event.finish[1]);
  for(let n=0;n<60;n++){driver.step({throttle:true});assert.equal(driver.racer.wallContact,false);}
  assert.ok(Math.hypot(driver.racer.x-event.start[0],driver.racer.z-event.start[1])>3);
 }
});
