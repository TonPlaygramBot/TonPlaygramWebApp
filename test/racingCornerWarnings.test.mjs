import assert from 'node:assert/strict';
import {test} from 'node:test';
import {racingCornerWarnings} from '../webapp/src/games/kartroyale/cornerWarnings.mjs';
test('bounded chevrons lead real sharp bends without any road/collision changes',()=>{
 const loop={length:400,width:9,points:[{x:0,z:0},{x:0,z:100},{x:100,z:100},{x:100,z:0}]};
 const before=structuredClone(loop),markers=racingCornerWarnings(loop);
 assert.ok(markers.length>=4&&markers.length<=8);
 assert.equal(markers.length%2,0);
 assert.ok(markers.every(m=>Number.isFinite(m.x+m.z+m.yaw)&&Math.abs(m.side)===1));
 assert.equal(markers.filter(m=>m.near).length,markers.length/2);
 assert.deepEqual(loop,before);assert.deepEqual(racingCornerWarnings({length:0,points:[]}),[]);
});
