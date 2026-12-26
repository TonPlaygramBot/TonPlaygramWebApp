import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readLudoEntryFloorPreset,saveLudoFloorPreference} from './ludoFloorPreference.mjs';
test('old automatic refresh options do not implicitly enable native floor',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 for(const id of ['hd50','fhd60','qhd90','uhd120','uhd144'])assert.equal(readLudoEntryFloorPreset(id,storage),undefined);
 for(const [id,p] of [['qhd90','qhd90'],['uhd120','uhd120'],['uhd144','uhd120'],['fhd60',undefined],['hd50',undefined]]){
  assert.equal(saveLudoFloorPreference(id,storage),true);
  assert.equal(readLudoEntryFloorPreset(id,storage),p);
  assert.equal(readLudoEntryFloorPreset(id==='uhd120'?'uhd144':'uhd120',storage),undefined);
 }
 assert.equal(saveLudoFloorPreference('bad',storage),false);assert.equal(m.size,1);
});
test('storage errors never prevent a live graphics change',()=>{
 const storage={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.equal(readLudoEntryFloorPreset('uhd120',storage),undefined);
 assert.equal(saveLudoFloorPreference('uhd120',storage),false);
});
