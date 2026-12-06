import test from 'node:test';
import assert from 'node:assert/strict';
import {royaleVitals as vitals,royaleVitalFeedback as feedback}
 from '../webapp/src/games/tiranastreets-november/battle-royale/royaleVitalFeedback.mjs';
test('shield absorption is distinguishable from health loss and recovery',()=>{
 assert.deepEqual(feedback(vitals(100,25),vitals(100,16)),{health:0,armor:-9,kind:'shield-loss'});
 assert.deepEqual(feedback(vitals(100,4),vitals(95,0)),{health:-5,armor:-4,kind:'health-loss'});
 assert.deepEqual(feedback(vitals(55,10),vitals(79,22)),{health:24,armor:12,kind:'recovery'});
});
test('startup or unchanged snapshots do not show false feedback',()=>{
 const start=vitals(100,0);
 assert.equal(feedback(null,start),null);
 assert.equal(feedback(start,vitals(99.8,0)),null);
 assert.equal(feedback(vitals(104,-5),vitals(100,NaN)),null);
});
