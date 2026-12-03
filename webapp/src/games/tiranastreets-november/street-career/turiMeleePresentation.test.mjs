import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleTuriPunch} from './turiMeleePresentation.mjs';

const contact=.16/.42;
test('the established contact tick aligns with each donor punch extension',()=>{
 const jab=sampleTuriPunch(contact,contact,false),cross=sampleTuriPunch(contact,contact,true);
 assert.ok(jab.left[2]>.60 && jab.left[2]-jab.right[2]>.4);
 assert.ok(cross.right[2]>.60 && cross.right[2]-cross.left[2]>.32);
 for(const [right,hand] of [[false,'left'],[true,'right']]){
  const apex=sampleTuriPunch(contact,contact,right)[hand][2];
  for(let i=0;i<=120;i++) assert.ok(sampleTuriPunch(i/120,contact,right)[hand][2]<=apex+1e-8);
 }
});
test('authored motion is bounded, ease-blended and rejects invalid timing',()=>{
 for(const right of [true,false]){
  assert.equal(sampleTuriPunch(0,contact,right).weight,0);
  assert.equal(sampleTuriPunch(1,contact,right).weight,0);
  for(let i=0;i<=120;i++){
   const p=sampleTuriPunch(i/120,contact,right);
   for(const wrist of [p.left,p.right])assert.ok(wrist.every(Number.isFinite)&&wrist[2]>=.105&&wrist[2]<=.72);
   assert.ok(p.weight>=0&&p.weight<=1);
  }
 }
 assert.equal(sampleTuriPunch(NaN,contact,true),null);
 assert.equal(sampleTuriPunch(.2,0,false),null);
 assert.equal(sampleTuriPunch(.2,1,false),null);
});
