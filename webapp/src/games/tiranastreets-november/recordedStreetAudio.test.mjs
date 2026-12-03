import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import { STREET_AUDIO_FILES, recordedStreetClip, hasRecordedDoor, recordedVehicleTransition } from './recordedStreetAudio.mjs';

test('played CC0 banks exist on game origin and total less than 240 KB', () => {
  let bytes = 0;
  const distinct = new Set();
  for (const path of Object.values(STREET_AUDIO_FILES)) {
    assert.match(path,/^\/assets\/tirana-street-audio\/v1\/[a-z-]+\.mp3$/);
    const file = readFileSync(new URL('../../../public'+path, import.meta.url));
    assert.equal(file.subarray(0,3).toString(),'ID3');
    bytes += file.length;
    distinct.add(createHash('sha256').update(file).digest('hex'));
  }
  assert.equal(distinct.size,4);
  assert.ok(bytes > 0 && bytes < 240000);
});

test('six independent footsteps alternate without crossing audio slots', () => {
  const starts = Array.from({length:7},(_,i) => recordedStreetClip('step-paved',i).start);
  assert.equal(new Set(starts.slice(0,6)).size,6);
  assert.equal(starts[0],starts[6]);
  assert.equal(recordedStreetClip('step-soft',1).bank,'sand');
  assert.equal(recordedStreetClip('step-wet',1).bank,'stone');
  assert.ok(recordedStreetClip('step-wet',1).cutoff < 10000);
  assert.ok(recordedStreetClip('step-paved',5).start+recordedStreetClip('step-paved',5).duration <= 3.6);
  assert.equal(recordedStreetClip('punch',0),null);
});

test('spatial metal collision variants, distinct doors and ignition use non-overlapping sprite windows',() => {
  const keys = [['door',0],['door-close',0],['crash-heavy',0],['crash-light',0],['crash-light',1],['ignition',0]];
  const ranges = keys.map(([k,n]) => recordedStreetClip(k,n));
  ranges.forEach((r,i) => {
    assert.equal(r.bank,'vehicle');
    assert.ok(r.start + r.duration <= (ranges[i+1]?.start ?? 5.4));
  });
});

test('vehicle transitions do not restart sounds after initial state or during stable occupancy', () => {
  const car = {id:'city-car',combustion:true};
  const electric = {id:'taxi',combustion:false};
  const silent = {close:false,ignition:false};
  assert.deepEqual(recordedVehicleTransition(undefined,car),silent);
  assert.deepEqual(recordedVehicleTransition(car,{...car}),silent);
  assert.deepEqual(recordedVehicleTransition(null,car),{close:true,ignition:true});
  assert.deepEqual(recordedVehicleTransition(null,electric),{close:true,ignition:false});
  assert.deepEqual(recordedVehicleTransition(car,null),{close:true,ignition:false});
  assert.deepEqual(recordedVehicleTransition(null,null),silent);
  assert.ok(hasRecordedDoor('electric'));
  assert.ok(!hasRecordedDoor('motorbike')&&!hasRecordedDoor('pedal'));
});
