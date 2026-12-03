import {test} from 'node:test';
import assert from 'node:assert/strict';
import {VERIFIED_LANDMARK_HEIGHTS as records} from '../webapp/src/games/tirana-city-source/verifiedLandmarkHeights.mjs';

const expected=[
 ['381061196',105,'www.archea.it'],
 ['795642504',112,'awards-api.skyscrapercenter.com'],
 ['1255594721',140,'www.mvrdv.com'],
];
test('uses architectural dimensions for the exact documented landmark IDs',()=>{
 for(const [id,height,host] of expected){
  const r=records[id];
  assert.equal(r.height,height,id);
  assert.equal(new URL(r.source).hostname,host,id);
  assert(!('p' in r),id+' must not supply a replacement footprint');
 }
});
