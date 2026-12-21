import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  CAREER_VERSION,beginCareerRun,commitCareerResult,getCareerPlan,readCareerProgress,rooftopCareerTelemetry,
} from './index.mjs';

const B='bowling-royale',R='rooftop-royale';
const gameKey=id=>'tonplaygram:private-royale:career:'+id;
const bid=getCareerPlan(B).map(m=>m.id),rid=getCareerPlan(R).map(m=>m.id);
const storage=(store=new Map())=>({
  store,writes:0,deny:false,
  getItem(key){return store.get(key)??null;},
  setItem(key,value){if(this.deny)throw Error('quota');store.set(key,value);this.writes++;},
});
const bowl=(score=65,strikes=0,spares=0)=>({score,pins:Math.min(score,75),strikes,spares,framesPlayed:10});
const roof=(courseId,falls=0,finished=true)=>({courseId,finished,checkpoints:finished?2:1,totalCheckpoints:2,elapsedMs:24000,falls});
const play=(s,game,missionId,telemetry)=>{
  const r=beginCareerRun(s,game,missionId);
  assert.equal(r.status,'started');
  return commitCareerResult(s,game,{...r.run,telemetry});
};
const states=p=>p.missions.map(m=>m.status);

test('stable mission ordering and game-specific saves; Career opens one goal without writing',()=>{
  assert.deepEqual(bid,['bowling-first-series','bowling-lane-reader','bowling-club-final']);
  assert.deepEqual(rid,['rooftop-atrium','rooftop-terraces','rooftop-skyline']);
  assert.equal(getCareerPlan('__proto__'),undefined);
  const s=storage();
  assert.deepEqual(states(readCareerProgress(s,B)),['available','locked','locked']);
  assert.equal(beginCareerRun(s,B,bid[2]).status,'locked-mission');
  assert.equal(beginCareerRun(s,R,bid[0]).status,'unknown-mission');
  assert.equal(s.writes,0);
  assert.equal(play(s,B,bid[0],bowl()).result.passed,true);
  assert.equal(readCareerProgress(s,R).status,'fresh');
  assert.equal(s.store.size,1);
});

test('Bowling goals require a completed round and exact score/marks; all three can unlock',()=>{
  const s=storage();
  const start=beginCareerRun(s,B,bid[0]);
  const unfinished=commitCareerResult(s,B,{...start.run,telemetry:{...bowl(),framesPlayed:9}});
  assert.equal(unfinished.status,'invalid-result');
  assert.equal(readCareerProgress(s,B).activeRun.runId,start.run.runId);
  assert.equal(commitCareerResult(s,B,{...start.run,telemetry:bowl(64)}).result.passed,false);
  assert.equal(play(s,B,bid[0],bowl(65)).result.passed,true);
  assert.equal(play(s,B,bid[1],bowl(85,1,0)).result.passed,false);
  assert.equal(play(s,B,bid[1],bowl(84,1,1)).result.passed,false);
  assert.equal(play(s,B,bid[1],bowl(85,1,1)).result.passed,true);
  assert.equal(play(s,B,bid[2],bowl(110,1,5)).result.passed,false);
  assert.equal(play(s,B,bid[2],bowl(110,2,0)).result.passed,true);
  assert.deepEqual(states(readCareerProgress(storage(s.store),B)),Array(3).fill('completed'));
});

test('first clear remains stable on replay, and duplicate/retry completion never advances twice',()=>{
  const s=storage();
  const first=beginCareerRun(s,B,bid[0]);
  const input={...first.run,telemetry:bowl()};
  const recorded=commitCareerResult(s,B,input);
  assert.equal(recorded.status,'recorded');
  const before=s.writes;
  // Same event after simulated reload with different client fields returns committed result.
  const resumed=storage(s.store);
  const dup=commitCareerResult(resumed,B,{...input,telemetry:bowl(200,7,2)});
  assert.equal(dup.status,'duplicate');
  assert.deepEqual(dup.result,recorded.result);
  assert.equal(s.writes,before);
  assert.equal(resumed.writes,0);
  const attempt=beginCareerRun(resumed,B,bid[1]);
  const retry=beginCareerRun(resumed,B,bid[1]);
  assert.notEqual(attempt.run.runId,retry.run.runId);
  assert.equal(commitCareerResult(resumed,B,{...attempt.run,telemetry:bowl(95,2,0)}).status,'stale-run');
  assert.equal(commitCareerResult(resumed,B,{...retry.run,missionId:bid[2],telemetry:bowl(95,2,0)}).status,'stale-run');
  assert.equal(commitCareerResult(resumed,B,{...retry.run,telemetry:bowl(95,2,0)}).result.passed,true);
  assert.equal(play(resumed,B,bid[0],bowl(120,2,0)).result.passed,true);
  assert.equal(readCareerProgress(resumed,B).missions[0].firstResult.runId,first.run.runId);
  assert.equal(commitCareerResult(resumed,B,input).status,'stale-run');
  assert.deepEqual(states(readCareerProgress(resumed,B)),['completed','completed','available']);
});

test('Rooftop needs correct course, all gates and finish; each route applies its own fall limit',()=>{
  const s=storage();
  const st=beginCareerRun(s,R,rid[0]);
  assert.equal(st.run.courseId,'atrium');
  assert.equal(commitCareerResult(s,R,{...st.run,telemetry:roof('terraces')}).status,'invalid-result');
  assert.equal(commitCareerResult(s,R,{...st.run,telemetry:{...roof('atrium'),checkpoints:1}}).status,'invalid-result');
  assert.equal(commitCareerResult(s,R,{...st.run,telemetry:roof('atrium',1,false)}).result.passed,false);
  assert.equal(play(s,R,rid[0],roof('atrium',4)).result.passed,true);
  assert.equal(play(s,R,rid[1],roof('terraces',3)).result.passed,false);
  assert.equal(play(s,R,rid[1],roof('terraces',2)).result.passed,true);
  assert.equal(play(s,R,rid[2],roof('skyline',1)).result.passed,false);
  assert.equal(play(s,R,rid[2],roof('skyline',0)).result.passed,true);
  assert.deepEqual(states(readCareerProgress(s,R)),Array(3).fill('completed'));
});

test('Rooftop terminal adapter converts real seconds, checkpoints and penalties without AI or malformed results',()=>{
  const r={mode:'career',courseId:'terraces',status:'finished',seconds:17.3874,penalties:2,checkpoints:2,totalCheckpoints:2,placement:1};
  assert.deepEqual(rooftopCareerTelemetry(r),{courseId:'terraces',finished:true,checkpoints:2,totalCheckpoints:2,elapsedMs:17387,falls:2});
  assert.equal(rooftopCareerTelemetry({...r,status:'timeout',checkpoints:1}).finished,false);
  for(const v of [undefined,{...r,mode:'ai'},{...r,seconds:Infinity},{...r,checkpoints:1},{...r,totalCheckpoints:3},{...r,penalties:-1}])
    assert.equal(rooftopCareerTelemetry(v),null);
});

test('invalid number bounds, malformed results and other-game run IDs never save',()=>{
  const s=storage();
  const st=beginCareerRun(s,B,bid[0]);
  const before=s.writes;
  for(const v of [{...bowl(),score:301},{...bowl(),strikes:8,spares:3},{...bowl(),pins:66},{...bowl(),score:NaN}])
    assert.equal(commitCareerResult(s,B,{...st.run,telemetry:v}).status,'invalid-result');
  assert.equal(commitCareerResult(s,R,{...st.run,telemetry:roof('atrium')}).status,'invalid-result');
  assert.equal(s.writes,before);
});

test('corrupt or future progress is not wiped; blocked storage fails closed; valid pending write is retryable',()=>{
  for(const [raw,status] of [['{','invalid'],['{"version":2}','unsupported'],
    [JSON.stringify({version:CAREER_VERSION,revision:1,attemptSeq:1,completed:[{}],activeRun:null,lastResult:null}),'invalid']]){
    const s=storage(new Map([[gameKey(B),raw]]));
    assert.equal(readCareerProgress(s,B).status,status);
    assert.equal(beginCareerRun(s,B,bid[0]).status,status);
    assert.equal(s.store.get(gameKey(B)),raw);assert.equal(s.writes,0);
  }
  assert.equal(readCareerProgress(null,B).status,'unavailable');
  const s=storage();
  const start=beginCareerRun(s,B,bid[0]);
  const input={...start.run,telemetry:bowl()};
  s.deny=true;
  assert.equal(commitCareerResult(s,B,input).status,'unavailable');
  assert.equal(readCareerProgress(s,B).activeRun.runId,start.run.runId);
  s.deny=false;
  assert.equal(commitCareerResult(s,B,input).status,'recorded');
  assert.equal(commitCareerResult(s,B,input).status,'duplicate');
});

test('a perfect Bowling game uses ten frame strikes, with two fill balls counted only in pins and score',()=>{
  const s=storage();
  const perfect={score:300,pins:120,strikes:10,spares:0,framesPlayed:10};
  for(const mission of bid)assert.equal(play(s,B,mission,perfect).result.passed,true);
  assert.deepEqual(states(readCareerProgress(s,B)),Array(3).fill('completed'));
});
