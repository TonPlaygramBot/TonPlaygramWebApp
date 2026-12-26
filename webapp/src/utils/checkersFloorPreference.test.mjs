import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readCheckersEntryFloorPreset,saveCheckersFloorPreference} from './checkersFloorPreference.mjs';
test('legacy/default/automatic profile alone does not activate native floor',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const entries=[['hz60_fhd',undefined],['hz90_2k','qhd90'],['hz120_4k','uhd120'],['hz144_6k','uhd120']];
 for(const [id] of entries)assert.equal(readCheckersEntryFloorPreset(id,storage),undefined);
 for(const [id,expected] of entries){
  assert.equal(saveCheckersFloorPreference(id,storage),true);
  assert.equal(readCheckersEntryFloorPreset(id,storage),expected);
  for(const [other] of entries.filter(x=>x[0]!==id))assert.equal(readCheckersEntryFloorPreset(other,storage),undefined);
 }
 assert.equal(saveCheckersFloorPreference('invalid',storage),false);
 assert.equal(map.size,1);
});
test('storage failure keeps normal default floor and does not abort session selection',()=>{
 const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.equal(readCheckersEntryFloorPreset('hz120_4k',blocked),undefined);
 assert.equal(saveCheckersFloorPreference('hz120_4k',blocked),false);
});
