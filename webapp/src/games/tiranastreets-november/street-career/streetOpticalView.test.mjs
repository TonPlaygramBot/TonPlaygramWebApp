import assert from 'node:assert/strict';
import test from 'node:test';
import {streetOpticalView} from './streetOpticalView.mjs';

const aim={aim:true,wall:1};
const pistol={weapon:'polyPistol01Attack',inventory:{}};
const rifle={weapon:'polyAssaultRifle01Attack',inventory:{scope4x:{}}};
const sniper={weapon:'dragunovAttack',inventory:{}};
test('virtual irons, native scope and an installed game optic agree with held-prop visibility',()=>{
 assert.deepEqual(streetOpticalView(pistol,aim),{mode:'iron',zoom:1,hideHeldProp:false});
 assert.deepEqual(streetOpticalView(rifle,aim),{mode:'scope',zoom:4,hideHeldProp:false});
 assert.deepEqual(streetOpticalView(sniper,aim),{mode:'scope',zoom:4,hideHeldProp:false});
});
test('vehicle transitions, interrupted aim and unavailable sight never zoom',()=>{
 const none={mode:'none',zoom:1,hideHeldProp:false};
 for(const incoming of [
  [rifle,{...aim,action:{kind:'reload'}}],
  [rifle,{...aim,wall:.79}],
  [rifle,{...aim,aim:false}],
  [{...rifle,carId:'car'},aim],
  [rifle,aim,{binoculars:true},true],
  [rifle,aim,{parachute:{open:true}}],
  [rifle,undefined],
  [{...rifle,health:0},aim]
 ])assert.deepEqual(streetOpticalView(...incoming),none);
});
test('binoculars show a non-weapon viewport and work without an equipped weapon',()=>{
 assert.deepEqual(streetOpticalView({weapon:''},{aim:false},{binoculars:true}),{mode:'binoculars',zoom:5,hideHeldProp:true});
});
