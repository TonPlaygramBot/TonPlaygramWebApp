import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plumeOpacity,plumeScale,thermalMix,softPlumeMask} from '../webapp/src/games/tiranastreets-november/blastPlumeVisuals.mjs';

test('flash appears immediately while plume and low dust ease in and settle',()=>{
 assert.ok(plumeOpacity(1,0,1)>.8);
 assert.equal(plumeOpacity(2,0,3),0);
 assert.equal(plumeOpacity(3,0,3),0);
 for(const kind of [2,3]){
  assert.ok(plumeOpacity(kind,.45,3)>plumeOpacity(kind,.03,3));
  assert.ok(plumeOpacity(kind,.45,3)>plumeOpacity(kind,2.8,3));
  assert.equal(plumeOpacity(kind,3,3),0);
 }
});
test('plume growth remains bounded and the warm color is shared at the transition',()=>{
 for(const kind of [1,2,3]){
  for(let frame=1;frame<120;frame++){
   const previous=plumeScale(kind,(frame-1)/120),next=plumeScale(kind,frame/120);
   assert.ok(next>=previous&&next<3.61);
  }
 }
 assert.ok(thermalMix(.34-1e-6)>.999999);
 assert.equal(thermalMix(.34),0);
 assert.equal(thermalMix(1),1);
 assert.match(softPlumeMask,/dot\(a,a\).*dot\(b,b\)/);
});
