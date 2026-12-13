import test from 'node:test';
import assert from 'node:assert/strict';
import {createCircuitPace,compareRacePace,scoreCircuit,readBook,storeBook} from '../webapp/src/games/kartroyale/circuitBook.mjs';
import {recordTimingGate,createRaceTelemetry} from '../webapp/src/games/kartroyale/raceTelemetry.mjs';

const track={id:'loop',length:200,width:8,points:[{x:0,z:0},{x:0,z:50},{x:50,z:50},{x:50,z:0}]};
const driver=()=>({id:'you',lap:1,progress:0,lapStartedAt:10,telemetry:createRaceTelemetry()});

function drive(entry,groups=1) {
  const pace=createCircuitPace(track,entry),me=driver();
  const gaps=[];
  // 40 marks. Cross each at the same simulation tick regardless of rendering cadence.
  for(const [lap,step] of [1,.9,.6].entries()){
    me.telemetry.valid=lap!==2;
    const start=me.lapStartedAt;
    pace.sample(me,start);
    for(let group=0;group<40;group+=groups)for(let i=group+1;i<=Math.min(group+groups,40);i++){
      const time=start+i*step;
      if(i%10===0)recordTimingGate(me,(i/10)%4,time);
      me.progress=lap+i/40;
      if(i===40){me.lap++;me.lapStartedAt=time;me.finished=me.lap>3;me.finishTime=time;}
      pace.sample(me,time);
      if(i===7)gaps.push(pace.live);
    }
  }
  return {result:{playerId:'you',trackId:track.id,racers:[me],bestPace:pace.best},gaps};
}

test('live gaps update before S1, survive batched steps and reject the quickest invalid lap',()=>{
  const run=drive();
  assert.deepEqual(run,drive(undefined,6));
  assert.deepEqual(run.gaps,[undefined,{delta:-.7,referenceLap:1},undefined]);
  assert.equal(run.result.bestPace.time,36);
  assert.equal(run.result.bestPace.ms.length,40);
  assert.equal(run.result.bestPace.ms[7],6300);
});

test('a saved circuit compares only matching geometry and surface, retaining older records without traces',()=>{
  const first=scoreCircuit({},drive().result,false);
  const storage={getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v};
  assert.equal(storeBook(first.book,storage),true);
  const book=readBook(storage),entry=book['dry/loop'];
  assert.deepEqual(drive(entry).gaps[0],{delta:.7,referenceLap:0});
  assert.equal(drive(book['rain/loop']).gaps[0],undefined);
  assert.equal(drive({...entry,pace:undefined}).gaps[0],undefined);
  assert.deepEqual(scoreCircuit(book,drive(entry).result,false).entry,entry);
  const changed=createCircuitPace({...track,width:10},entry),me=driver();
  changed.sample(me,10);me.progress=.15;changed.sample(me,16);
  assert.equal(changed.live,undefined);
  for(const pace of [{...entry.pace,time:2},{...entry.pace,ms:[0,10]},{...entry.pace,ms:Array(641).fill(0)},
      {...entry.pace,ms:[0,86,21,...Array(37).fill(40)]}]){
    const restored=readBook({getItem:()=>JSON.stringify({'dry/loop':{...entry,pace}})});
    assert.deepEqual(restored['dry/loop'].best,entry.best);
    assert.equal(restored['dry/loop'].pace,undefined);
  }
});

test('reversing through a mark cannot rewrite a reading, and recovery discards the lap',()=>{
  const {entry}=scoreCircuit({},drive().result,false);
  const pace=createCircuitPace(track,entry),me=driver();
  pace.sample(me,10);me.progress=.25;pace.sample(me,19);
  assert.equal(pace.live.delta,0);
  me.progress=.2;pace.sample(me,20);assert.equal(pace.live,undefined);
  me.progress=.25;pace.sample(me,21);assert.equal(pace.live,undefined);
  me.progress=.3;pace.sample(me,22);assert.equal(pace.live.delta,1.2);
  me.telemetry.valid=false;pace.sample(me,23);assert.equal(pace.live,undefined);
  assert.equal(pace.best,undefined);
});

test('finish graph compares two real, complete, valid laps and keeps order unchanged',()=>{
  const a={valid:true,time:40,sectors:[10,10,10,10]};
  const b={valid:true,time:39.5,sectors:[9.2,10.3,9,11]};
  const bad={...a,valid:false},broken={...b,time:32};
  const laps=[bad,a,b];
  assert.deepEqual(compareRacePace(laps),{lap:3,referenceLap:2,delta:-.5,changes:[-.8,.3,-1,1]});
  assert.deepEqual(compareRacePace([a],b),{lap:1,referenceLap:0,delta:.5,changes:[.8,-.3,1,-1]});
  assert.equal(compareRacePace([bad,a,broken]),undefined);
  assert.deepEqual(laps,[bad,a,b]);
});
