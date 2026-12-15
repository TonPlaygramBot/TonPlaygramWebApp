import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMBIENCE_SAMPLE_RATE, AMBIENCE_SECONDS, FOLEY_SAMPLE_RATE, FOLEY_VARIANTS,
  streetFoleyKey, streetStep, synthesizeFoley, synthesizeStreetBed
} from './streetFoley.mjs';

const stat = samples => ({
  peak: samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0),
  energy: samples.reduce((sum,v) => sum + v*v, 0),
  roughness: samples.reduce((sum,v,i) => i ? sum + (v-samples[i-1])**2 : sum, 0),
});

test('known events choose distinct clips, including the previously silent crash', () => {
  assert.equal(streetFoleyKey('crash',7), 'crash-light');
  assert.equal(streetFoleyKey('crash',25), 'crash-heavy');
  assert.equal(streetFoleyKey('crash',NaN), 'crash-heavy');
  assert.equal(streetFoleyKey('shot'), null);
  assert.equal(streetFoleyKey('not-an-event'), null);
  for (const k of ['step-paved','step-wet','step-soft','land','door','punch','kick','block','egg-splat','tomato-splat'])
    assert.equal(streetFoleyKey(k),k);
});

test('clip banks are small, deterministic, unclipped, varied, and ramp to zero', () => {
  let bytes=0;
  for (const k of ['step-paved','step-wet','step-soft','land','door','punch','kick','block','crash-light','crash-heavy','egg-splat','tomato-splat']) {
    const takes=Array.from({length:FOLEY_VARIANTS},(_,v)=>synthesizeFoley(k,v));
    assert.deepEqual(takes[0],synthesizeFoley(k,0));
    assert.notDeepEqual(takes[0],takes[1]);
    for (const samples of takes) {
      bytes += samples.byteLength;
      assert.ok(samples.length > .1*FOLEY_SAMPLE_RATE && samples.length < .7*FOLEY_SAMPLE_RATE);
      assert.equal(samples[0],0);
      assert.equal(Math.abs(samples.at(-1)),0);
      const {energy,peak}=stat(samples);
      assert.ok(energy>1 && peak<.95, `${k}: peak ${peak}, energy ${energy}`);
    }
  }
  assert.ok(bytes < 1.1*1024*1024);
  assert.ok(stat(synthesizeFoley('crash-heavy')).energy > stat(synthesizeFoley('crash-light')).energy*1.5);
  assert.ok(stat(synthesizeFoley('step-wet')).roughness > stat(synthesizeFoley('step-soft')).roughness*1.8);
});

test('footsteps follow ground and surface, skip airborne time, quicken at speed, and never burst after a long frame', () => {
  const at = {grounded:true,onFoot:true,paved:true,rain:0};
  assert.equal(streetStep(1,3,.1,at).key,'step-paved');
  assert.equal(streetStep(1,3,.1,{...at,rain:.7}).key,'step-wet');
  assert.equal(streetStep(1,3,.1,{...at,paved:false,rain:.7}).key,'step-soft');
  assert.deepEqual(streetStep(1,3,.1,{...at,grounded:false}),{next:0,key:null,gain:0});
  assert.deepEqual(streetStep(1,3,.1,{...at,onFoot:false}),{next:0,key:null,gain:0});
  assert.deepEqual(streetStep(1,NaN,.1,at),{next:0,key:null,gain:0});
  const longFrame=streetStep(0,9,300,at);
  assert.deepEqual(longFrame,streetStep(0,9,.15,at));
  const count=speed=>{
    let next=0,hits=0;
    for(let i=0;i<180;i++) {
      const step=streetStep(next,speed,.0167,at);next=step.next;
      if (step.key) hits++;
    }
    return hits;
  };
  assert.ok(count(7)>count(3));
});

test('procedural UI and movement takes stay distinct, tapered and under 360 KiB',()=>{
  let bytes=0;
  const keys=['ui-open','ui-sweep','ui-ready','shoe-scuff','shoe-splash','cloth-lift'];
  for(const key of keys) {
    const first=synthesizeFoley(key,0);
    assert.deepEqual(first,synthesizeFoley(key,FOLEY_VARIANTS));
    for(let i=0;i<FOLEY_VARIANTS;i++) {
      const pcm=synthesizeFoley(key,i);
      if (i) assert.notDeepEqual(pcm,first);
      assert.ok(pcm[0]===0 && pcm.at(-1)===0);
      const {peak,energy}=stat(pcm);
      assert.ok(energy>1 && peak<.8,key);
      bytes+=pcm.byteLength;
    }
  }
  assert.ok(bytes<360*1024);
  assert.ok(stat(synthesizeFoley('shoe-splash')).roughness > stat(synthesizeFoley('shoe-scuff')).roughness);
});

test('city, Lana and rolling loops are distinct and their crossfade limits seam discontinuity', () => {
  const kinds=['city','river','rolling'];
  const loops=kinds.map(synthesizeStreetBed);
  assert.equal(synthesizeStreetBed('unknown'),null);
  for(const [i,samples] of loops.entries()) {
    assert.deepEqual(samples,synthesizeStreetBed(kinds[i]));
    assert.equal(samples.length,AMBIENCE_SAMPLE_RATE*AMBIENCE_SECONDS);
    assert.ok(stat(samples).peak<1);
    const seam=Math.abs(samples.at(-1)-samples[0]);
    const meanDelta=Math.sqrt(stat(samples).roughness/samples.length);
    assert.ok(seam<4*meanDelta,`${kinds[i]} loop seam ${seam}/${meanDelta}`);
  }
  const rough=loops.map(l=>stat(l).roughness);
  assert.ok(rough[1] > rough[2] && rough[2] > rough[0]);
});
