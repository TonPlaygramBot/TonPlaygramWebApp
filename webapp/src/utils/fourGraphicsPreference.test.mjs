import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFourGraphicsPreference,writeFourGraphicsPreference,fourFloorPreset} from './fourGraphicsPreference.mjs';

test('fresh/invalid storage retains FHD default, explicitly selected presets survive new entry',()=>{
  const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  assert.equal(readFourGraphicsPreference(storage),'fhd60');
  for(const value of ['hd50','fhd60','qhd90','uhd120']){
    assert.equal(writeFourGraphicsPreference(value,storage),true);
    assert.equal(readFourGraphicsPreference(storage),value);
    assert.equal(fourFloorPreset(value),['qhd90','uhd120'].includes(value)?value:undefined);
  }
  assert.equal(values.size,1);
  assert.equal(writeFourGraphicsPreference('invalid',storage),false);
  values.set([...values.keys()][0],'invalid');
  assert.equal(readFourGraphicsPreference(storage),'fhd60');
});
test('unavailable or throwing storage must not stop the current visit',()=>{
  const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
  assert.equal(readFourGraphicsPreference(blocked),'fhd60');
  assert.equal(writeFourGraphicsPreference('uhd120',blocked),false);
  assert.equal(fourFloorPreset(readFourGraphicsPreference(blocked)),undefined);
});
