import assert from 'node:assert/strict';
import test from 'node:test';
import {makeTrack,TRACKS,createRacer,STEP,stepRace,aiInput} from './simulation.mjs';
import {GhostRecorder} from './ghostLap.mjs';
import {createSectorPractice} from './sectorPractice.mjs';
const track=makeTrack(TRACKS[0].id);
const driver=createRacer(track,'me','Me',0,true);
const record=new GhostRecorder(null,'test',null,true);
const options={localTrackRivals:true,localSteeringPolish:true};
for(let i=1;i<=20000&&record.review.length<1;i++) {
 stepRace([driver],track,STEP,i*STEP,'pro',options);
 record.update(driver,i*STEP);
}
const [entry]=record.review;
function drive(run){
  for(let tick=1;tick<6000;tick++){
    const time=tick*STEP;
    const input=aiInput(run.racer,track,time,'pro',[run.racer],options);
    if(run.step(input,STEP,time))return run.status(time);
  }
  assert.fail('Run never ended');
}

test('each recorded sector starts at the actual entry, follows its line and finishes through the ordered gate',()=>{
  const before=structuredClone({driver,entry});
  for(const sector of [1,2,3,4]){
    const run=createSectorPractice(track,entry,sector,driver);
    const start=run.status(0);
    assert.equal(start.delta,0);
    assert.equal(start.progress,0);
    assert.equal(run.racer.x,start.ghost.x);
    assert.equal(run.racer.z,start.ghost.z);
    assert.equal(run.racer.kartId,driver.kartId);
    assert.equal(run.racer.ai,false);
    assert.ok(run.racer.speed>0);
    assert.ok(run.line.every((p,i)=>i===0||p.at>run.line[i-1].at));
    assert.equal(run.target,entry.ghost.sectors[sector-1]);
    assert.equal(run.pose(run.target+.01),null);
    const result=drive(run);
    assert.equal(result.outcome,'finished');
    assert.equal(result.progress,1);
    assert.equal(result.remaining,0);
    assert.equal(result.delta,result.elapsed-run.target);
    assert.equal(run.racer.gates,sector+1);
    assert.equal(run.step({recover:true},STEP,100),'finished');
  }
  assert.deepEqual({driver,entry},before);
});

test('recovering, retirement, timeout and a dirty finish are distinct results and retries reset them',()=>{
  const fresh=()=>createSectorPractice(track,entry,4,driver);
  let run=fresh();
  assert.equal(run.step({recover:true},STEP,STEP),'recovery');
  run=fresh();
  run.racer.retired=true;
  assert.equal(run.step({},STEP,STEP),'retired');
  run=fresh();
  assert.equal(run.step({brake:true},STEP,run.status(0).limit),'timeout');
  run=fresh();
  run.racer.telemetry.clean=false;
  assert.equal(drive(run).clean,false);
  assert.equal(fresh().status(0).clean,true);
  assert.deepEqual(drive(fresh()),drive(fresh()));
});

test('reversing past the starting line never awards a finish, stale paths never spawn',()=>{
  const run=createSectorPractice(track,entry,1,driver);
  const end=track.points.at(-1);
  Object.assign(run.racer,{x:end.x,z:end.z,index:track.points.length-1});
  assert.equal(run.status(1).progress,0);
  assert.equal(run.status(1).delta,1);
  const stale=structuredClone(entry);
  stale.ghost.samples[0][1]+=5000;
  assert.equal(createSectorPractice(track,stale,1,driver),null);
  for(const sector of [0,2.2,5])assert.equal(createSectorPractice(track,entry,sector,driver),null);
});
