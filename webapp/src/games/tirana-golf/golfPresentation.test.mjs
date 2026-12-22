import test from 'node:test';
import assert from 'node:assert/strict';
import {golfSwingTimeline,sampleGolfSwing,golfSoundEvents,drainGolfSounds,createGolfAudio} from './golfPresentation.mjs';
import {createGolfRound,planGolfShot,aimGolfAt,currentGolfHole} from './golfCore.mjs';
test('contact aligns swing arc and ball release for every club and reduced motion',()=>{
 for(const club of ['driver','iron','wedge','putter'])for(const reduced of [false,true]){
  const t=golfSwingTimeline(club,.8,reduced);
  assert.equal(sampleGolfSwing(0,t).arc,-0);
  assert.ok(sampleGolfSwing(t.contact*.72,t).arc<0);
  assert.equal(sampleGolfSwing(t.contact,t).arc,-0);
  assert.ok(sampleGolfSwing(t.peak,t).arc>0);
  assert.equal(sampleGolfSwing(t.finish,t).arc,0);
  assert.equal(sampleGolfSwing(t.finish+2,t).arc,0);
  assert.ok(sampleGolfSwing(t.finish-.001,t).arc<.0001);
 }
 assert.ok(golfSwingTimeline('putter',.8).amplitude<golfSwingTimeline('driver',.8).amplitude);
});
test('event schedule follows exact simulated samples and avoids repeated phase sounds',()=>{
 const round=createGolfRound({holeIds:['farke-approach']});
 const shot=planGolfShot(round,{club:'iron',power:.62,heading:aimGolfAt(round.ball,currentGolfHole(round).cup)});
 const events=golfSoundEvents(shot);assert.deepEqual(events[0],{kind:'strike',t:0});
 assert.ok(events.every((e,i)=>i===0||e.t>=events[i-1].t));
 for(const event of events.slice(1))assert.ok(shot.samples.some(s=>s.t===event.t&&s.phase===(event.kind==='land'?'roll':event.kind)));
 assert.deepEqual(golfSoundEvents({samples:[{phase:'roll',t:0},{phase:'roll',t:.1},{phase:'cup',t:.18}]}),[{kind:'strike',t:0},{kind:'cup',t:.18}]);
});
test('audio unavailability does not throw or block gameplay',()=>{const audio=createGolfAudio();audio.unlock();assert.equal(audio.emit('strike','iron',.5),false);audio.mute(true);audio.dispose();audio.unlock();});

test('very short and long replays return to the address pose without a held follow-through',()=>{
 for(const duration of [0,.08,.3,15])for(const reduced of [true,false]){
  const t=golfSwingTimeline('putter',.3,reduced,duration);
  assert.ok(t.finish<=t.contact+(duration+.24)/1.5+1e-9);
  assert.equal(sampleGolfSwing(t.contact+(duration+.24)/1.5,t).arc,0);
  for(let x=t.peak;x<t.finish-.005;x+=.005)assert.ok(sampleGolfSwing(x+.005,t).arc<=sampleGolfSwing(x,t).arc+1e-9);
 }
});
test('late foreground frames skip stale impacts rather than burst replay',()=>{
 const events=[{t:0,kind:'strike'},{t:.8,kind:'bounce'},{t:1.05,kind:'land'},{t:2,kind:'cup'}];
 assert.deepEqual(drainGolfSounds(events,0,2.05),{index:4,event:events[3]});
 assert.deepEqual(drainGolfSounds(events,0,3),{index:4,event:null});
 assert.deepEqual(drainGolfSounds(events,0,.1),{index:1,event:events[0]});
});
