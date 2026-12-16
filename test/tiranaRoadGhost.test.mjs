import assert from 'node:assert/strict';
import {test} from 'node:test';
import {TrialRecorder,MAX_GHOST_SAMPLES} from '../webapp/src/games/tiranastreets-november/street-career/trialGhost.mjs';
import {RoadTrials,ROAD_TRIALS} from '../webapp/src/games/tiranastreets-november/street-career/roadTrials.mjs';

const sedan=Object.freeze({carId:'sedan',health:100,speed:11,x:0,z:0,heading:0});
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.001,actual+' ≠ '+expected);

test('playback interpolates position, road speed and the short turn across ±π without sharing mutable samples',()=>{
  const tape=new TrialRecorder();
  const player={...sedan,heading:Math.PI-.1};
  tape.push(0,player);
  Object.assign(player,{x:2,speed:14,heading:-Math.PI+.1});
  tape.push(100,player);
  const lap=tape.push(150,{...player,x:2.5},true);
  player.x=-500;
  assert.ok(Object.isFrozen(lap));
  assert.equal(lap.size,3);
  assert.equal(lap.timeMs,150);
  assert.equal(lap.pose(-1),null);
  assert.equal(lap.pose(NaN),null);
  assert.equal(lap.pose(151),null);
  const point=lap.pose(50);
  close(point.x,1);
  close(point.speed,12.5);
  close(Math.abs(point.heading),Math.PI);
  point.x=900;
  close(lap.pose(50).x,1);
  close(lap.pose(150).x,2.5);
  assert.equal(tape.push(170,player,true),undefined);
});

test('long laps compact within budget, preserve stops and include the last instant',()=>{
  const tape=new TrialRecorder();
  for(let i=0;i<=12000;i++){
    tape.push(100*i,{...sedan,z:Math.min(i,800)});
  }
  const lap=tape.push(1200017,{...sedan,z:801},true);
  assert.ok(lap.size<=MAX_GHOST_SAMPLES);
  assert.ok(lap.size*5*4<=40960);
  assert.equal(lap.pose(0).z,0);
  close(lap.pose(27050).z,270.5);
  close(lap.pose(700000).z,800);
  close(lap.pose(1200017).z,801);
});

test('corrupt positions, large jumps and missing time cannot connect unrelated streets',()=>{
  for(const [dt,point] of [[100,{x:300}],[100,{heading:Infinity}],[1000,{z:2}]]){
    const tape=new TrialRecorder();
    tape.push(0,sedan);
    tape.push(dt,{...sedan,...point});
    assert.equal(tape.push(dt+100,sedan,true),undefined);
  }
});

// Follow the gates with a deterministic, continuously moving driver. No
// renderer, timeouts or storage are involved in recording a run.
function lap(trials,id,metresPerSecond){
  assert.ok(trials.start(id));
  assert.equal(trials.ghostPose(),null);
  const {gates}=trials.active.course;
  const driver={...sedan,...gates[0],speed:metresPerSecond};
  assert.equal(trials.tick(.1,driver,0),'start');
  for(let i=0;i<gates.length;i++){
    const a=gates[i],b=gates[(i+1)%gates.length];
    const dx=b.x-a.x,dz=b.z-a.z;
    const count=Math.ceil(Math.hypot(dx,dz)*10/metresPerSecond);
    driver.heading=Math.atan2(-dx,-dz);
    for(let frame=1;frame<=count&&trials.active;frame++){
      driver.x=a.x+dx*frame/count;
      driver.z=a.z+dz*frame/count;
      trials.tick(.1,driver,trials.active.time);
    }
  }
  assert.equal(trials.active,null);
  return trials.result.splits.at(-1);
}

test('each loop races its fastest session lap alongside independent saved records',()=>{
  const trials=new RoadTrials({pyramid:{runs:1,splits:[5000,10000,15000,20000,25000]}});
  const prior=trials.records;
  const first=lap(trials,'pyramid',10);
  assert.equal(prior.pyramid.runs,1);
  const original=trials.sessionLap('pyramid');
  assert.equal(original.timeMs,first);
  assert.ok(!trials.result.improved);
  assert.equal(trials.records.pyramid.splits.at(-1),25000);
  assert.ok(lap(trials,'pyramid',8)>first);
  assert.equal(trials.sessionLap('pyramid'),original);
  const best=lap(trials,'pyramid',18);
  assert.ok(best<first);
  const reference=trials.sessionLap('pyramid');
  assert.equal(reference.timeMs,best);
  assert.equal(original.timeMs,first);
  assert.equal(trials.sessionLap('toptani'),undefined);
  lap(trials,'toptani',17);
  assert.equal(trials.sessionLap('pyramid'),reference);
  assert.ok(trials.start('pyramid'));
  const start={...sedan,...ROAD_TRIALS[0].gates[0]};
  trials.tick(.1,start,10);
  trials.tick(.1,start,10.1);
  assert.deepEqual(trials.ghostPose(),reference.pose(100));
  trials.toggleGhost();
  assert.equal(trials.ghostPose(),null);
  trials.tick(.1,start,10.2);
  trials.toggleGhost();
  assert.deepEqual(trials.ghostPose(),reference.pose(200));
  assert.equal(trials.tick(.1,{...start,carId:null},10.3),'reset');
  assert.equal(trials.ghostPose(),null);
  trials.cancel();
  assert.equal(trials.sessionLap('pyramid'),reference);
  assert.deepEqual(Object.keys(trials.records.pyramid).sort(),['runs','splits']);
  const records=structuredClone(trials.records);
  trials.restore(records);
  assert.deepEqual(trials.records,records);
  for(const course of ROAD_TRIALS)assert.equal(trials.sessionLap(course.id),undefined);
});
