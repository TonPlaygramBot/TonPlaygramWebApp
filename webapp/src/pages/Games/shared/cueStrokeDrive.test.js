import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {advancePoolRoyalCueStroke,cueStrikeDuration,sampleCueStrokeTimeline} from '../poolRoyaleCueStrokeTimeline.js';

test('soft, medium and firm strokes have distinct bounded visual durations',()=>{
 assert.ok(cueStrikeDuration(0) > cueStrikeDuration(.5));
 assert.ok(cueStrikeDuration(.5) > cueStrikeDuration(1));
 assert.equal(cueStrikeDuration(.5,110),110);
 assert.equal(cueStrikeDuration(-20),cueStrikeDuration(0));
 assert.equal(cueStrikeDuration(3),cueStrikeDuration(1));
});
test('natural release builds speed through contact without moving backwards',()=>{
 const times=[0,20,40,60,80];
 const positions=times.map(elapsed=>sampleCueStrokeTimeline({elapsed,strikeDuration:100,hitArmRatio:.8}));
 const distances=positions.slice(1).map((v,i)=>v.t-positions[i].t);
 assert.ok(distances.every((dx,i)=>dx>0 && (!i||dx>distances[i-1])));
 assert.equal(positions[3].hitArmed,false);
 assert.equal(positions[4].hitArmed,true);
 assert.equal(positions[4].t,1);
 assert.equal(sampleCueStrokeTimeline({elapsed:40,strikeDuration:100,hitArmRatio:.8,animationStyle:'linear'}).t,.5);
});
test('contact is visible before the once-only shot callback on a skipped frame',()=>{
 const cue=new THREE.Object3D();
 const contactPos=new THREE.Vector3(2,3,4);
 let impacts=0;
 const stroke={startTime:0,idlePos:new THREE.Vector3(),pullPos:new THREE.Vector3(1,2,3),
  contactPos,strikeDuration:cueStrikeDuration(1),onImpact(){assert.ok(cue.position.equals(contactPos));impacts++;}};
 advancePoolRoyalCueStroke(cue,stroke,8);
 assert.equal(impacts,0);
 assert.equal(advancePoolRoyalCueStroke(cue,stroke,160).phase,'hold');
 assert.equal(impacts,1);
 advancePoolRoyalCueStroke(cue,stroke,180);
 advancePoolRoyalCueStroke(cue,stroke,240);
 assert.equal(impacts,1);
});
