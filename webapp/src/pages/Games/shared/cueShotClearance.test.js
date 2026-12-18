import assert from 'node:assert/strict';
import test from 'node:test';
import {cueStrokeIsClear,resolveCueShotClearance} from './cueShotClearance.js';

const box = (min, max) => ({min,max});
const straight = (spin, angle) => {
  const tip = {x:spin.x * .55,y:1 + spin.y * .58,z:-.88};
  return {tip,back:{x:tip.x,y:tip.y + Math.tan(angle) * 27,z:tip.z - 27},pull:2};
};
const dimensions = {tipRadius:.11,buttRadius:.26,clothY:0};
const resolve = input => resolveCueShotClearance({posesFor:straight,...dimensions,...input});
const rail = box({x:-8,y:0,z:-6},{x:8,y:1.1,z:-3});

test('open table preserves exact spin and original level cue',()=>{
 const spin={x:-.4,y:-.55};
 assert.deepEqual(resolve({spin}),{spin,elevation:0,blocked:false,limited:false});
});
test('low draw behind a cushion is reduced to legal contact, not silently reversed',()=>{
 const spin={x:0,y:-.75};
 const legal=resolve({spin,boxes:[rail],maxElevation:.18});
 assert.equal(legal.blocked,false);
 assert.equal(legal.limited,true);
 assert.ok(legal.spin.y<=0 && legal.spin.y>spin.y);
 assert.equal(cueStrokeIsClear(straight(legal.spin,legal.elevation),{...dimensions,boxes:[rail]}),true);
 assert.equal(cueStrokeIsClear(straight(spin,.18),{...dimensions,boxes:[rail]}),false);
});
test('a ball directly behind the contact blocks the strike; moving it sideways restores spin',()=>{
 const spin={x:0,y:-.65};
 const blocker={x:0,y:1,z:-2.12,radius:1};
 assert.equal(resolve({spin,balls:[blocker]}).blocked,true);
 const legal=resolve({spin,balls:[{...blocker,x:2.2}]});
 assert.equal(legal.blocked,false);
 assert.deepEqual(legal.spin,spin);
});
test('rail overhang requires actual elevation even with a centred spin selection',()=>{
 const plan=resolve({spin:{x:0,y:0},boxes:[rail]});
 assert.ok(plan.elevation>0);
 assert.equal(plan.blocked,false);
 assert.equal(plan.limited,false);
 assert.equal(cueStrokeIsClear(straight(plan.spin,plan.elevation),{...dimensions,boxes:[rail]}),true);
});
test('the swept backswing catches a narrow obstacle beyond the stationary butt',()=>{
 const pose=straight({x:0,y:0},0);
 const distant=box({x:-.04,y:.98,z:-28.315},{x:.04,y:1.02,z:-28.307});
 assert.equal(cueStrokeIsClear({...pose,pull:0},{...dimensions,boxes:[distant]}),true);
 assert.equal(cueStrokeIsClear(pose,{...dimensions,boxes:[distant]}),false);
});
test('a pocket gap is not treated as a continuous invisible cushion',()=>{
 const lip=[box({x:-8,y:0,z:-6},{x:-.6,y:1.15,z:-3}),box({x:.6,y:0,z:-6},{x:8,y:1.15,z:-3})];
 const spin={x:.1,y:-.73};
 const legal=resolve({spin,boxes:lip});
 assert.deepEqual(legal.spin,spin);
 assert.equal(legal.elevation,0);
 assert.equal(legal.blocked,false);
});
test('invalid pose does not animate or release a shot, and cloth is enforced',()=>{
 assert.equal(resolve({spin:{x:0,y:0},posesFor:()=>null}).blocked,true);
 assert.equal(cueStrokeIsClear({tip:{x:0,y:.05,z:0},back:{x:0,y:1,z:2}},dimensions),false);
});
test('every impact and follow-through pose must be clear',()=>{
 const base=straight({x:0,y:0},0);
 const obstacle={x:2,y:1,z:-8,radius:.7};
 const shifted={tip:{...base.tip,x:2},back:{...base.back,x:2},pull:2};
 assert.equal(resolve({spin:{x:0,y:0},balls:[obstacle],posesFor:()=>base}).blocked,false);
 assert.equal(resolve({spin:{x:0,y:0},balls:[obstacle],posesFor:()=>[base,shifted]}).blocked,true);
});
