import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLocalRaceHighlights,LOCAL_RACE_HIGHLIGHTS_KEY,sampleLocalReplay} from './localRaceHighlights.mjs';
import {createRivalRun} from './rivalRun.mjs';

const source=readFileSync(new URL('./renderer.ts',import.meta.url),'utf8');
const left=source.indexOf('  private finish() {')+'  private finish() {'.length;
const right=source.indexOf('\n  }\n  pause(',left);
// Run the actual renderer result handoff without creating a WebGL context.
const finish=Function('standings','trialStandings',source.slice(left,right));
const now=Date.UTC(2026,11,17);
const monday=Date.UTC(2026,11,14)/86400000;
const initial=JSON.stringify({v:1,week:monday,clean:1,bests:{direct:66}});

function run(mode){
 let bytes=initial, reads=0, writes=0, result;
 const storage={
  getItem(key){assert.equal(key,LOCAL_RACE_HIGHLIGHTS_KEY);reads++;return bytes;},
  setItem(key,data){assert.equal(key,LOCAL_RACE_HIGHLIGHTS_KEY);writes++;bytes=data;}
 };
 const highlights=createLocalRaceHighlights();
 const r=mode==='rival'?createRivalRun(500):undefined;
 let racers;
 for(let i=0;i<=360;i++){
  const t=i/60;
  racers=[
   {id:'player',ai:false,x:1.5,z:8*t,yaw:0,speed:8,progress:8*t/500,slipstream:0,finished:i===360,finishTime:6},
   {id:'opponent',name:'Rival',ai:true,x:0,z:3+7*t,yaw:0,speed:7,progress:(3+7*t)/500}
  ];
  if(i>0)r?.step(racers[0],racers,1/60);
  if(i<360)highlights.sample(t,racers,'player');
 }
 finish.call({
  rivalRun:r,me:'player',time:6,racers,track:{id:'tirana-brryli'},
  localHighlights:{finish:(elapsed,drivers,id,options)=>highlights.finish(elapsed,drivers,id,{...options,now,storage})},
  releaseDrivingLine(){},canRecordLocalHighlights(){return true;},sprintStatus(){},
  onFinish(value){result=value;}
 },p=>p,p=>p);
 return {result,bytes,reads,writes};
}

test('Rival Run replays a physical pass without drafting, medals or weekly writes',()=>{
 const {result,bytes,reads,writes}=run('rival');
 assert.deepEqual(result.rivalRun,{passes:0,medal:null});
 assert.equal(writes,0);
 assert.equal(reads,0);
 assert.equal(bytes,initial);
 assert.equal(result.localHighlights.exhibition,true);
 assert.equal('weekly' in result.localHighlights,false);
 assert.equal(result.localHighlights.replay.duration,5);
 assert.equal(sampleLocalReplay(result.localHighlights.replay,2).racers.length,2);
});

test('the same physical pass still advances the normal circuit challenge and supplies replay',()=>{
 const {result,bytes,reads,writes}=run('circuit');
 assert.equal(result.rivalRun,undefined);
 assert.equal(writes,1);
 assert.equal(reads,1);
 assert.equal(JSON.parse(bytes).clean,2);
 assert.equal(result.localHighlights.weekly.clean,2);
 assert.equal(result.localHighlights.replay.duration,5);
});
