import assert from 'node:assert/strict';
import test from 'node:test';
import {captureKartControl, createHeldRaceInput, isKartGestureActive} from '../webapp/src/games/kartroyale/heldRaceInput.mjs';

test('drift and boost stay engaged through thumb jitter, then release at neutral',()=>{
 for(const [kind,samples] of [
  ['drift',[.49,.57,.54,.51,.56,.44,.52,.58,0]],
  ['boost',[26,31,29,27,32,19,28,33,0]],
 ]){
  let active=false;
  assert.deepEqual(samples.map(amount=>active=isKartGestureActive(amount,active,kind)),
   [false,true,true,true,true,false,false,true,false],kind);
  assert.equal(isKartGestureActive(NaN,true,kind),false);
 }
});

test('gesture release does not cancel the other thumb or keyboard',()=>{
 const input=createHeldRaceInput();
 input.hold('control:12','steer',-.55);
 input.hold('gesture:12','drift',true);
 input.hold('control:13','throttle',true);
 input.hold('gesture:13','boost',true);
 input.hold('keyboard:space','drift',true);
 input.release('gesture:12');
 assert.deepEqual([input.read().steer,input.read().drift,input.read().boost],[-.55,true,true]);
 input.release('keyboard:space');
 assert.equal(input.read().drift,false);
 input.release('control:13');input.release('gesture:13');
 assert.deepEqual([input.read().throttle,input.read().boost,input.read().steer],[false,false,-.55]);
 input.clear();assert.equal(input.read().steer,0);
});

test('capture failures reject a canceled pointer without poisoning the next press',()=>{
 const calls=[];
 assert.equal(captureKartControl({setPointerCapture(id){calls.push(id);throw Error('Pointer inactive');}},11),false);
 assert.equal(captureKartControl({},12),false);
 assert.equal(captureKartControl({setPointerCapture(id){calls.push(id);}},13),true);
 assert.deepEqual(calls,[11,13]);
});
