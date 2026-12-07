import assert from 'node:assert/strict';
import test from 'node:test';
import {sampleTuriSymmetry} from '../webapp/src/games/tiranastreets-november/street-career/turiSymmetryField.mjs';
test('preserves the collar and never applies the fitted field outside the head',()=>{
 const out=new Float64Array(12);
 sampleTuriSymmetry(0,1.50,.01,out);assert.ok(out.every(x=>x===0));
 sampleTuriSymmetry(.2,1.6,0,out);assert.ok(out.every(x=>x===0));
 sampleTuriSymmetry(0,1.528,.038,out);assert.deepEqual([...out.slice(0,3)],[0,0,0]);
});
test('refines left and right face positions within a small bounded displacement',()=>{
 const out=new Float64Array(12);let moved=0;
 for(const x of [-.074,-.055,-.035,0,.035,.055,.074])for(const y of [1.555,1.58,1.62,1.67]){
  sampleTuriSymmetry(x,y,.064,out);
  assert.ok(out.every(Number.isFinite));
  const d=Math.hypot(out[0],out[1],out[2]);
  assert.ok(d<.004);
  if(d>.00012)moved++;
 }
 assert.ok(moved>8);
});
