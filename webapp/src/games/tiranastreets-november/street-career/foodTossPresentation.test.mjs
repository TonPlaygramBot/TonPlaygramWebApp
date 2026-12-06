import test from 'node:test';
import assert from 'node:assert/strict';
import {isFoodToss,sampleFoodToss,FOOD_TOSS_SECONDS} from './foodTossPresentation.mjs';
import {FOOD_TOSS_SOURCE_SHA256} from './foodTossClip.mjs';

test('only a matching accepted Career event starts the food prop follow-through',()=>{
 for(const weapon of ['egg','tomato']){
  const cue=Object.freeze({kind:'throw',weapon,at:10});
  assert.equal(isFoodToss(cue),true);
  assert.equal(sampleFoodToss(cue,9.99,weapon),undefined);
  const start=sampleFoodToss(cue,10,weapon);
  assert.equal(Math.hypot(start.x,start.y,start.z),0);
  assert.equal(start.hideHeld,true);
  assert.equal(sampleFoodToss(cue,10.24,'other'),undefined);
  assert.equal(sampleFoodToss(cue,10+FOOD_TOSS_SECONDS,weapon),undefined);
 }
 for(const event of [{kind:'food-hit',weapon:'egg'},{kind:'shot',weapon:'tomato'},{kind:'throw',weapon:'other'},{kind:'throw'}]){
  assert.equal(isFoodToss(event),false);
  assert.equal(sampleFoodToss({...event,at:10},10.1,event.weapon),undefined);
 }
});
test('authored wrist arc is bounded, eases to idle and reveals next prop before idle',()=>{
 const cue={kind:'throw',weapon:'egg',at:0};
 assert.equal(FOOD_TOSS_SOURCE_SHA256,'0815dd05531cae9bc313fc9c0ba81330bc72f8e19ec45f73738e74ddc5796a43');
 let largest=0,old=sampleFoodToss(cue,0,'egg');
 for(let i=1;i<500;i++){
  const next=sampleFoodToss(cue,i/1000,'egg');
  largest=Math.max(largest,Math.hypot(next.x,next.y,next.z));
  assert.ok(Math.hypot(next.x-old.x,next.y-old.y,next.z-old.z)<.03);
  old=next;
 }
 assert.ok(largest>.15&&largest<.36);
 assert.ok(Math.hypot(old.x,old.y,old.z)<.002);
 assert.equal(old.hideHeld,false);
});
