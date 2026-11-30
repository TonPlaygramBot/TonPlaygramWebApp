import test from 'node:test';
import assert from 'node:assert/strict';
import {arcadeActionCue,arcadeBlastFrame} from './arcadeActionCue.mjs';

test('accepted action cues distinguish existing arcade presentation classes',()=>{
  const cue=(kind,weapon,category)=>arcadeActionCue({kind,weapon},weapon,category);
  const cases=[
    ['punch','combatKnife','melee','swipe'],['kick','','melee','impact'],
    ['punch','punch','melee','impact'],['shot','polyHandGrenade01Attack','launcher','ring'],
    ['shot','polyMolotov01Attack','launcher','spark'],['fire','c4Charge','explosive','marker'],
    ['fire','arcadeDrone','drone','marker'],['fire','tool','equipment','marker'],
    ['shot','any','marksman','focus'],['shot','any','shotgun','scatter'],
    ...['rifle','sidearm','smg'].map(cat=>['shot','any',cat,'pulse']),
    ['throw','tomato','throwable','toss'],['reload-complete','','','ready']
  ];
  for(const [kind,id,c,result] of cases)assert.equal(cue(kind,id,c),result);
  assert.equal(cue('button-down','combatKnife','melee'),null);
  assert.equal(cue('rejected','polyMolotov01Attack','launcher'),null);
  assert.equal(cue('shot','foreign-id','unknown'),null);
});

test('blast cue is a bounded, soft visual fade rather than a gameplay radius',()=>{
  assert.equal(arcadeBlastFrame(-1),null);
  assert.equal(arcadeBlastFrame(.54),null);
  assert.equal(arcadeBlastFrame(Infinity),null);
  assert.ok(arcadeBlastFrame(.35).scale>arcadeBlastFrame(.10).scale);
  assert.ok(arcadeBlastFrame(.50).opacity<arcadeBlastFrame(.25).opacity);
  for(let age=0;age<.54;age+=.016){
    const frame=arcadeBlastFrame(age);
    assert.ok(frame.opacity>=0&&frame.opacity<.4&&frame.scale<2.75);
  }
});
