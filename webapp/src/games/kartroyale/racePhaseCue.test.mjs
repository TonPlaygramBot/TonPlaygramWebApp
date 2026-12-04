import test from 'node:test';
import assert from 'node:assert/strict';
import {racePhaseCue} from './racePhaseCue.mjs';

const ahead = {ahead:true, position:1, meters:9};
const behind = {ahead:false, position:3, meters:9};
const baseline = {lap:1,lapTime:6,speed:15,position:2,rivals:[ahead,behind]};
test('all track IDs use the actual lap for the three event beats', () => {
  for (const id of ['short', 'wide', 'night']) {
    const frame = {...baseline,track:{id},lapTime:2};
    assert.equal(racePhaseCue(frame),'launch');
    assert.equal(racePhaseCue({...frame,lap:2}),'middle');
    assert.equal(racePhaseCue({...frame,lap:3}),'final');
    assert.equal(racePhaseCue({...frame,lap:3,nightShowdown:'ahead'}),null);
  }
});
test('live rival spacing distinguishes drafting, pack, chasing and defending', () => {
  assert.equal(racePhaseCue(baseline),'pack');
  assert.equal(racePhaseCue({...baseline,slipstream:.3}),'draft');
  assert.equal(racePhaseCue({...baseline,rivals:[ahead]}),'chase');
  assert.equal(racePhaseCue({...baseline,position:1,rivals:[{...behind,position:2}]}),'defend');
  assert.equal(racePhaseCue({...baseline,rivals:[{...ahead,finished:true}]}),null);
  assert.equal(racePhaseCue({...baseline,reversing:true}),null);
});
test('protects other modes and does not claim a pass out of a recovery or while airborne', () => {
  for (const excluded of [{online:true},{timeTrial:true},{freeRoam:true},{combat:{}},
    {countdown:2},{retired:true},{telemetry:{valid:false}},{airborne:true},{drifting:true},{speed:0}]) {
    assert.equal(racePhaseCue({...baseline,...excluded}),null);
  }
});
