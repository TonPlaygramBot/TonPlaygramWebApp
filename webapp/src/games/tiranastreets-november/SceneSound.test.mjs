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
