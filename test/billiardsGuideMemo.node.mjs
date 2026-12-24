import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createBilliardsGuideMemo,billiardsPhysicalGuide} from '../webapp/src/pages/Games/billiardsPhysicalGuide.js';

test('physical aim cache is single-entry, scene-local and exact; null and reset are safe',()=>{
  let builds=0;
  const a=createBilliardsGuideMemo(),b=createBilliardsGuideMemo(),geometry={};
  const key=['cue',1,2,'target',3,4,.2,.7,geometry];
  const compute=()=>({id:++builds});
  const first=a.read(key,compute);
  for(let i=0;i<1000;i++)assert.equal(a.read(key.slice(),compute),first);
  assert.equal(builds,1);
  for(let i of [1,2,4,5,6,7]) {
    const changed=key.slice();changed[i]+=1e-10;
    const next=a.read(changed,compute);
    assert.notEqual(next,first);
    assert.equal(a.read(changed.slice(),compute),next);
  }
  const replaced=key.slice();replaced[8]={};
  assert.notEqual(a.read(replaced,compute),first);
  assert.notEqual(b.read(key,compute),first);
  const missed=a.read(['blocked'],()=>null);
  assert.equal(missed,null);
  assert.equal(a.read(['blocked'],()=>{throw Error('null result was not cached')}),null);
  a.clear();assert.notEqual(a.read(key,compute),first);
});
