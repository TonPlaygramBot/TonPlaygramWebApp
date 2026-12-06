import assert from 'node:assert/strict';
import {test} from 'node:test';
import {racingPuddleWater,racingRearWheelContacts,RACING_PUDDLE_MASK} from '../webapp/src/games/kartroyale/raceWetContact.mjs';
test('puddle interiors and dry gaps repeat deterministically with finite edges',()=>{
 const wet=new Set(),values=[];
 for(let x=-12;x<=12;x+=.18)for(let z=-12;z<=12;z+=.21){
  const v=racingPuddleWater(x,z);
  assert.ok(v>=0&&v<=1);
  wet.add(v>.55); values.push(v);
  assert.equal(racingPuddleWater(x,z),v);
 }
 assert.equal(wet.size,2);assert.ok(values.some(v=>v>.95));assert.ok(values.some(v=>v>0&&v<1));
 assert.match(RACING_PUDDLE_MASK,/float rrWater=/);
 assert.equal(racingPuddleWater(Infinity,0),0);
});
test('sample each trailing wheel separately and suppress airborne/slow spray',()=>{
 const r={x:5,z:6,yaw:0,speed:18,bodyWidth:1.5,bodyLength:2,airborne:false};
 const [left,right]=racingRearWheelContacts(r);
 assert.ok(left.x<r.x&&right.x>r.x&&left.z===right.z&&left.z<r.z);
 assert.ok(racingRearWheelContacts({...r,speed:-10}).every(w=>w.z>r.z));
 for(const patch of [{speed:3},{finished:true},{airborne:true},{rollTime:1},{x:NaN}])
  assert.equal(racingRearWheelContacts({...r,...patch}),null);
});
