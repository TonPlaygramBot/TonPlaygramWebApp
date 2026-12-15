import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SceneSound } from './SceneSound.ts';
import { recordedMotorMix } from './cityMixAudio.mjs';

// Exercise the real mixer, including deferred decoding, without a browser,
// network or hardware clock. Record Web Audio automation at each source.
class Param {
  value = 0;
  events = [];
  setValueAtTime(value,time) { this.events.push([value,time]); }
  linearRampToValueAtTime(value,time) { this.events.push([value,time]); }
  exponentialRampToValueAtTime(value,time) { this.events.push([value,time]); }
  setTargetAtTime(value,time) { this.events.push([value,time]); }
  cancelScheduledValues() {}
}
class Node {
  gain=new Param(); frequency=new Param(); playbackRate=new Param(); pan=new Param();
  threshold=new Param(); ratio=new Param();
  connect(next) { this.next=next; return next; }
  disconnect() { this.disconnected=true; }
  start(...args) { this.startArgs=args; }
  stop() { this.stopped=true; }
}
class Context {
  destination=new Node(); currentTime=1; sampleRate=24000; sources=[];
  createGain() { return new Node(); }
  createStereoPanner() { return new Node(); }
  createBiquadFilter() { return new Node(); }
  createDynamicsCompressor() { return new Node(); }
  createBufferSource() { const node=new Node(); this.sources.push(node); return node; }
  createOscillator() { return this.createBufferSource(); }
  createBuffer(_,length,rate) {
    return {duration:length/rate,getChannelData:()=>new Float32Array(length),copyToChannel(){}};
  }
  async decodeAudioData() { return {duration:7}; }
  async resume() { this.state='running'; }
  async suspend() { this.state='suspended'; }
  async close() { this.state='closed'; }
}
async function mixer(t, decoded=true) {
  const old=globalThis.AudioContext;
  globalThis.AudioContext=Context;
  t.mock.method(globalThis,'fetch',async()=>({ok:decoded,arrayBuffer:async()=>new ArrayBuffer(4)}));
  const sound=new SceneSound();
  t.after(()=>{sound.dispose(); if(old) globalThis.AudioContext=old; else delete globalThis.AudioContext;});
  await sound.unlock();
  await new Promise(resolve=>setImmediate(resolve));
  return {sound,context:sound.context};
}
const point = {x:4,z:0,at:2};

test('a planar city cue follows the listener floor, with mirrored stereo after a turn',async t=>{
  const {sound}=await mixer(t);
  sound.setListener({x:0,y:95,z:0},0);
  const right=sound.spatial(point);
  assert.deepEqual(right,sound.spatial({...point,y:95}));
  assert.ok(sound.spatial({...point,y:0}).gain<right.gain);
  sound.setListener({x:0,y:95,z:0},Math.PI);
  assert.equal(sound.spatial(point).pan,-right.pan);
});

test('one nearby surface contact gets two tapered textures, with no replay of its marker',async t=>{
  const {sound,context}=await mixer(t);
  const contact={...point,hitKind:'vehicle'};
  sound.event('hit',contact);
  sound.event('hit',{...contact});
  const [main,tail]=context.sources;
  assert.equal(sound.activeVoices,2);
  assert.notEqual(main.startArgs[1],tail.startArgs[1]);
  assert.ok(tail.startArgs[0]>main.startArgs[0]);
  for(const source of context.sources){
    const gain=source.next.next.gain.events;
    assert.equal(gain[0][0],0);
    assert.ok(gain[1][0]>0);
    assert.equal(gain.at(-1)[0],0);
    assert.ok(Math.abs(gain.at(-1)[1]-source.startArgs[0]-source.startArgs[2]/source.playbackRate.value)<1e-6);
  }
  sound.event('hit',{...contact,x:-4});
  assert.equal(sound.activeVoices,4);
  sound.event('hit',{...contact,at:2.2});
  assert.equal(sound.activeVoices,6);
  assert.notEqual(context.sources[4].playbackRate.value,main.playbackRate.value);
  sound.event('hit',{...contact,x:110});
  assert.equal(sound.activeVoices,7);
});

test('unrecognized impacts stay silent even without the recorded bank',async t=>{
  const {sound}=await mixer(t,false);
  for(const hitKind of [undefined,'actor','air']) sound.event('hit',{...point,hitKind});
  assert.equal(sound.activeVoices,0);
  sound.event('hit',{...point,hitKind:'building'});
  assert.ok(sound.activeVoices>0);
});

test('distant events leave foreground capacity and pausing cancels pending layers and duplicate history',async t=>{
  const {sound,context}=await mixer(t);
  for(let i=0;i<90;i++) sound.event('fracture',{x:100,z:i*2,at:2});
  const distant=sound.activeVoices;
  assert.ok(distant>0 && distant<=sound.maxVoices-4);
  sound.event('shot',point,true);
  assert.ok(sound.activeVoices>distant);
  for(let i=0;i<40;i++) sound.tone(600,.1,.08);
  assert.equal(sound.activeVoices,sound.maxVoices);
  sound.suspend();
  assert.equal(sound.activeVoices,0);
  assert.ok(context.sources.every(s=>s.stopped && s.disconnected));
  await sound.unlock();
  sound.event('shot',point,true);
  sound.event('shot',{...point},true);
  assert.equal(sound.activeVoices,2);
  sound.setVolume(0);
  assert.equal(sound.activeVoices,0);
  sound.dispose();
  assert.equal(context.state,'closed');
});

test('shared event aliases deduplicate by position and owner, and rearm on a fresh timeline',async t=>{
  const {sound}=await mixer(t);
  sound.event('blast',{...point,owner:'first'});
  sound.event('explosion',{...point,owner:'first',at:2.01});
  assert.equal(sound.activeVoices,2);
  sound.event('explosion',{...point,owner:'second'});
  assert.equal(sound.activeVoices,4);
  sound.resetTimeline();
  sound.event('blast',{...point,owner:'first'});
  assert.equal(sound.activeVoices,6);
});

test('mute silences moving, ambient and retiring loops, with no new sources until unmuted',async t=>{
  const {sound,context}=await mixer(t);
  sound.loop('rotor',25,.06,320,'triangle',.6);
  sound.ambience('city',.05,600);
  const motor=recordedMotorMix({speed:10});
  assert.ok(sound.recordedMotor(motor));
  sound.recordedMotor(null);
  assert.ok(sound.recordedMotor(motor));
  assert.equal(context.sources.length,6);
  sound.setVolume(0);
  for(const source of context.sources){
    const gain=source.next.next.gain;
    assert.equal(gain.events.at(-1)[0],0);
  }
  sound.loop('turbine',100,.05);
  sound.event('fracture',point);
  assert.equal(context.sources.length,6);
  sound.setVolume(.8);
  sound.event('fracture',point);
  assert.equal(sound.activeVoices,2);
  sound.dispose();
  assert.ok(context.sources.every(s=>s.stopped && s.disconnected));
});

test('progress and completion use distinct simulation markers, even without the decoded bank',async t=>{
  const {sound,context}=await mixer(t,false);
  for (const fps of [30,60,120]) {
    const start=context.sources.length;
    for(let frame=0;frame<fps*2;frame++){
      context.currentTime=10+frame/fps;
      sound.actionProgress(context.currentTime,12,frame===0 ? 10 : undefined);
    }
    assert.equal(context.sources.length-start,2);
    const [open,sweep]=context.sources.slice(start);
    assert.equal(open.startArgs[0],10);
    assert.equal(sweep.startArgs[0],11);
    const pan=sweep.next.next.next.pan.events;
    assert.ok(pan[0][0]<0 && pan[1][0]>0);
    context.currentTime=12;
    sound.actionProgress(12,0,undefined,12);
    sound.actionProgress(12,0,undefined,12);
    assert.equal(context.sources.length-start,3);
    assert.ok(context.sources.at(-1).next.next.next.pan.value>0);
    for(const node of context.sources.slice(start)) node.onended();
    assert.equal(sound.activeVoices,0);
  }
});

test('cancelled progress fades only its own layers and cannot announce a stale completion',async t=>{
  const {sound,context}=await mixer(t);
  sound.event('door');
  sound.actionProgress(2,3,2);
  assert.equal(context.sources.length,3);
  sound.actionProgress(2.1,0);
  assert.ok(!context.sources[0].stopped);
  assert.ok(context.sources.slice(1).every(node=>node.stopped));
  sound.actionProgress(2.4,4,2.4);
  sound.actionProgress(3,4,undefined,3);
  assert.equal(context.sources.length,5);
  sound.actionProgress(3.91,4);
  assert.equal(context.sources.length,5);
  sound.actionProgress(4,0);
  sound.actionProgress(4.1,0,undefined,4);
  assert.equal(context.sources.length,5);
  sound.actionProgress(5,6,5);
  sound.suspend();
  await sound.unlock();
  sound.actionProgress(6,0,undefined,6);
  assert.equal(context.sources.length,7);
});

test('footfalls alternate locally, layer the wet surface and release on lift',async t=>{
  const {sound,context}=await mixer(t);
  sound.footfall('step-paved',.6);
  sound.footfall('step-wet',.6);
  const [left,scuff,right,splash]=context.sources;
  assert.ok(left.next.next.next.pan.value<0 && right.next.next.next.pan.value>0);
  assert.equal(left.buffer,right.buffer);
  assert.notEqual(scuff.buffer,splash.buffer);
  assert.ok(scuff.startArgs[0]>left.startArgs[0] && splash.startArgs[0]>right.startArgs[0]);
  sound.lift();
  assert.ok(context.sources.slice(0,4).every(node=>node.stopped));
  assert.equal(context.sources.length,5);
  assert.ok(!context.sources.at(-1).stopped);
  sound.resetTimeline();
  sound.footfall('step-soft',.6);
  assert.ok(context.sources.at(-2).next.next.next.pan.value<0);
});

test('muted and delayed frames do not bank UI sounds for a later burst',async t=>{
  const {sound,context}=await mixer(t,false);
  sound.setVolume(0);
  sound.actionProgress(1,2,1);
  sound.setVolume(.8);
  sound.actionProgress(1.5,2);
  sound.actionProgress(2,0,undefined,2);
  assert.equal(sound.activeVoices,0);
  sound.actionProgress(3.55,4,3);
  assert.equal(sound.activeVoices,1);
  assert.equal(context.sources[0].next.next.next.pan.events.length,2);
});

test('surface tails load once on demand and vary without adding voices or delayed replays',async t=>{
  const {sound,context}=await mixer(t);
  const loads=()=>fetch.mock.calls.filter(c=>String(c.arguments[0]).includes('contact-variations'));
  assert.equal(loads().length,0);
  sound.event('hit',{...point,hitKind:'vehicle'});
  assert.equal(context.sources.length,2);
  assert.equal(context.sources[1].buffer,sound.recordings.get('game-cues'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(context.sources.length,2);
  const variations=sound.recordings.get('contact-variations');
  assert.ok(variations);
  for(const [i,kind] of ['vehicle','building','vehicle','fracture','ground','vehicle','vehicle'].entries()){
    sound.event(kind==='fracture' ? kind : 'hit',{...point,at:i+3,hitKind:kind});
    const tail=context.sources.at(-1);
    assert.equal(tail.buffer,variations);
    assert.equal(tail.startArgs[1],[3,0,4,6,1,5,3][i]*.36);
    assert.ok(tail.startArgs[2]<=.31);
    assert.equal(context.sources.length,4+i*2);
  }
  assert.equal(loads().length,1);
  sound.dispose();
  assert.equal(loads()[0].arguments[1].signal.aborted,true);
  assert.equal(sound.recordings.size,0);
});

test('shorter or interrupted variation downloads leave basic texture playback intact',async t=>{
  const {sound,context}=await mixer(t);
  context.decodeAudioData=async()=>({duration:.9});
  sound.event('fracture',point);
  await new Promise(resolve=>setImmediate(resolve));
  sound.event('fracture',{...point,at:4});
  assert.equal(context.sources.length,4);
  assert.equal(context.sources.at(-1).buffer,sound.recordings.get('game-cues'));
});
