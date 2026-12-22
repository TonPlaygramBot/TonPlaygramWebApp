import test from 'node:test';
import assert from 'node:assert/strict';
import {createBowlingAudioTrack,createBowlingAudio} from '../webapp/src/games/bowling-royale/bowlingAudio.mjs';
import {simulateBowlingRoll} from '../webapp/src/games/bowling-royale/bowlingCore.mjs';
test('release, contact and pit emitted once as animation crosses exact physics event time',()=>{
 const result=simulateBowlingRoll({start:0,aim:0,power:.8,spin:0},1023);
 const events=new Map(result.pinEvents.map(e=>[e.id,e]));
 const audio=createBowlingAudioTrack(result,events,720);
 const counts={};let first=-1;
 for(let ms=0;ms<=result.duration*720+30;ms+=10){
  for(const {kind} of audio.roll(ms)){counts[kind]=(counts[kind]||0)+1;if(kind==='pin'&&first<0)first=ms;}
  assert.deepEqual(audio.roll(ms),[]);
 }
 assert.equal(counts.release,1);assert.equal(counts.pit,1);assert.ok(counts.pin>0);
 assert.ok(first>=Math.min(...result.pinEvents.map(e=>e.t*720)));
 assert.ok(first-Math.min(...result.pinEvents.map(e=>e.t*720))<10);
});
test('late resumed frame skips stale impacts, return phases are distinct and one-shot',()=>{
 const track=createBowlingAudioTrack({duration:5,gutterTime:1},new Map([[1,{t:2}]]),720);
 assert.deepEqual(track.roll(3600),[{kind:'pit',strength:1}]);
 assert.deepEqual(track.returning(.16),[{kind:'conveyor',strength:1}]);
 assert.deepEqual(track.returning(.16),[]);
 assert.deepEqual(track.returning(.60),[{kind:'lift',strength:1}]);
 assert.deepEqual(track.returning(.96),[{kind:'rack',strength:1}]);
});
test('no supported AudioContext is a safe no-op',async()=>{
 const a=createBowlingAudio({Context:null});assert.equal(await a.unlock(),false);assert.equal(a.play('pin'),false);a.roll(7);a.setMuted(true);a.dispose();a.dispose();
});
