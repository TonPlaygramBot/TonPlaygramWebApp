import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readMurlanEntryFloorPreset,saveMurlanFloorPreference} from './murlanFloorPreference.mjs';
test('legacy or auto Ultra alone must not enable native floor; explicit matching preset does',()=>{
 const map=new Map(),storage={getItem:key=>map.get(key),setItem:(k,v)=>map.set(k,v)};
 for(const id of ['fhd60','smooth90','uhd120'])assert.equal(readMurlanEntryFloorPreset(id,storage),undefined);
 assert.equal(saveMurlanFloorPreference('smooth90',storage),true);
 assert.equal(readMurlanEntryFloorPreset('smooth90',storage),'qhd90');
 assert.equal(readMurlanEntryFloorPreset('uhd120',storage),undefined);
 assert.equal(saveMurlanFloorPreference('uhd120',storage),true);
 assert.equal(readMurlanEntryFloorPreset('uhd120',storage),'uhd120');
 assert.equal(saveMurlanFloorPreference('fhd60',storage),true);
 assert.equal(readMurlanEntryFloorPreset('fhd60',storage),undefined);
 assert.equal(saveMurlanFloorPreference('invalid',storage),false);
 assert.equal(map.size,1);
});
test('blocked or missing storage cannot enable floor or abort live graphics selection',()=>{
 const bad={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.equal(readMurlanEntryFloorPreset('uhd120',bad),undefined);
 assert.equal(saveMurlanFloorPreference('uhd120',bad),false);
});
