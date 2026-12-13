import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recordTimingGate,createRaceTelemetry} from '../webapp/src/games/kartroyale/raceTelemetry.mjs';
import {scoreCircuit,liveSplit,readBook,storeBook,recordId} from '../webapp/src/games/kartroyale/circuitBook.mjs';

function run(){
  const me={id:'driver',lap:1,lapStartedAt:0,telemetry:createRaceTelemetry(),finished:true,finishTime:125};
  for(const [i,split] of [[11,11,10,9],[10,11,9,9],[5,5,4,6]].entries()){
    me.telemetry.clean=i===0;
    me.telemetry.valid=i!==2;
    let t=me.lapStartedAt;
    split.forEach((seconds,j)=>recordTimingGate(me,(j+1)%4,t+=seconds));
    me.lapStartedAt=t;me.lap++;
  }
  return {trackId:'tirana-lana',racers:[{},me],playerId:me.id};
}

test('gates keep individual laps and an invalid fast lap cannot win a sector reference',()=>{
  const finish=run(),timing=finish.racers[1].telemetry;
  assert.deepEqual(timing.laps.map(l=>l.time),[41,39,20]);
  assert.equal(timing.laps[2].valid,false);
  timing.sectors=[10,10.5,10.22];
  assert.deepEqual(liveSplit(timing),{index:2,delta:.72});
  assert.deepEqual(liveSplit(timing,{time:38,sectors:[8,11,10,9]}),{index:2,delta:1.72});
  timing.valid=false;
  assert.equal(liveSplit(timing),undefined);
  for(let i=0;i<10;i++)recordTimingGate(finish.racers[1],0,400+i);
  assert.equal(timing.laps.length,3);
});

test('separate weather records, preserved best marks and clean laps across repeated finishes',()=>{
  const result=run(),first=scoreCircuit({},result,false);
  assert.deepEqual(first.entry,{place:2,clean:true,best:result.racers[1].telemetry.laps[1]});
  assert.equal(first.improved,true);
  const next=run();next.racers.reverse();next.racers[0].telemetry.laps.forEach(l=>l.clean=false);
  const second=scoreCircuit(first.book,next,false);
  assert.equal(second.entry.place,1);assert.equal(second.entry.clean,true);
  assert.equal(second.improved,false);
  assert.equal(first.entry.place,2);
  const wet=scoreCircuit(second.book,next,true);
  assert.equal(wet.entry.clean,false);
  assert.equal(wet.previous,null);
  assert.deepEqual(wet.book[recordId(result.trackId,false)],second.entry);
  const storage={getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v};
  assert.equal(storeBook(wet.book,storage),true);
  assert.deepEqual(readBook(storage),wet.book);
});

test('no marks from remote sessions, special events, incomplete laps, missing drivers or retirement',()=>{
  for(const flag of ['online','combat','openSprint','nightBoulevard','timeTrial','battleCareerMission','captainDuel','cityJob','actionCareer']){
    assert.equal(scoreCircuit({},{...run(),[flag]:true},false),undefined,flag);
  }
  const r=run(),me=r.racers[1];
  assert.equal(scoreCircuit({},{...r,playerId:'absent'},false),undefined);
  me.finished=false;assert.equal(scoreCircuit({},r,false),undefined);
  me.finished=true;me.retired=true;assert.equal(scoreCircuit({},r,false),undefined);
  me.retired=false;me.telemetry.laps.pop();assert.equal(scoreCircuit({},r,false),undefined);
});

test('corrupt or inaccessible storage cannot fabricate records',()=>{
  assert.deepEqual(readBook({getItem:()=>'{'}),{});
  const r=readBook({getItem:()=>JSON.stringify({'dry/test':{place:1,clean:1,best:{time:21,sectors:[1,2,3,4],valid:true}},unrelated:{place:1}})});
  assert.deepEqual(r,{'dry/test':{place:1,clean:false,best:null}});
  assert.equal(storeBook({},{setItem(){throw new Error('quota');}}),false);
});
