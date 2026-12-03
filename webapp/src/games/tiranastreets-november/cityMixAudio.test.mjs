import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CITY_MIX_AUDIO_FILES, cityMixClip, worldCityCue, localCityCue, uniqueCityCue, recordedMotorMix } from './cityMixAudio.mjs';

test('actual public assets have supported headers and add less than 120 kB', () => {
  let bytes=0;
  for(const [name,url] of Object.entries(CITY_MIX_AUDIO_FILES)) {
    assert.match(url,/^\/assets\/tirana-street-audio\/v2\/[a-z-]+\.(mp3|wav)$/);
    const payload=readFileSync(new URL('../../../public'+url,import.meta.url));
    if(name==='game-cues') assert.equal(payload.subarray(0,3).toString(),'ID3');
    else {
      assert.equal(payload.subarray(0,4).toString(),'RIFF');
      assert.equal(payload.readUInt32LE(24),24000);
      assert.equal(payload.readUInt16LE(22),1);
      assert.ok(payload.readUInt32LE(40)/48000 > .5);
      assert.ok(Math.abs(payload.readInt16LE(44)-payload.readInt16LE(payload.length-2))<200);
    }
    bytes+=payload.length;
  }
  assert.ok(bytes>110000&&bytes<120000);
});
test('game-only sprite clips remain inside distinct slots, including the long stylized tail',()=>{
  const names=['action-pop','action-pop','motion-swish','motion-cloth','action-click',
    'action-latch','contact-metal','contact-glass','action-boom'];
  const spans=names.map((name,i)=>cityMixClip(name,i));
  spans.forEach((r,i)=>assert.ok(r.start+r.duration<=(spans[i+1]?.start??6.6)));
  assert.deepEqual(cityMixClip('action-pop',0),cityMixClip('action-pop',2));
  assert.equal(cityMixClip('toString'),null);
});
test('shared effects and solo action events do not play duplicate layers',()=>{
  const shared=['shot','reload','launch','blast','vehicle-explosion','fracture','vehicle-disabled'];
  for(const name of shared) {
    assert.ok(worldCityCue(name));
    assert.equal(localCityCue(name),null);
  }
  for(const name of ['throw','vault','parachute-open','reload-complete']){
    assert.ok(localCityCue(name));
    assert.equal(worldCityCue(name),null);
  }
  assert.equal(worldCityCue('hit','actor'),null);
  assert.equal(worldCityCue('hit','vehicle').cue,'contact-metal');
  assert.equal(worldCityCue('blood'),null);
});
test('exact-time reload duplicate is suppressed and a rewound game can start a fresh timeline',()=>{
  assert.ok(uniqueCityCue(undefined,4));
  assert.ok(!uniqueCityCue(4,4));
  assert.ok(!uniqueCityCue(4,4.04));
  assert.ok(uniqueCityCue(4,4.18));
  assert.ok(uniqueCityCue(4,.2));
  assert.ok(!uniqueCityCue(4,NaN));
});
test('two vehicle recordings crossfade with bounded valid controls while coasting and reversing',()=>{
  const idle=recordedMotorMix({speed:0,rpm:900,acceleration:0});
  const low=recordedMotorMix({speed:6,rpm:2500,acceleration:2});
  const fast=recordedMotorMix({speed:28,rpm:4900,acceleration:4});
  const reverse=recordedMotorMix({speed:-6,rpm:2500,acceleration:-2});
  assert.equal(idle.drive.gain,0);
  assert.ok(idle.idle.gain>0&&fast.drive.gain>low.drive.gain);
  assert.deepEqual(low,reverse);
  for(const mix of [low,fast,recordedMotorMix({speed:Infinity,rpm:Infinity,acceleration:NaN})]){
    assert.ok(mix.drive.gain+mix.idle.gain<=.20);
    for(const v of Object.values(mix))assert.ok(v.rate>=.7&&v.rate<=1.45&&v.gain>=0&&v.cutoff<=2000);
  }
});
