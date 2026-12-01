import assert from 'node:assert/strict';
import {test} from 'node:test';
import {makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {courseClearance,waterClearance} from '../webapp/src/games/kartroyale/raceCourse.mjs';
import {NIGHT_BOULEVARD_ID} from '../webapp/src/games/kartroyale/nightBoulevard.mjs';
import {planNightShowdown,createNightShowdown} from '../webapp/src/games/kartroyale/nightShowdown.mjs';
const track=makeTrack(NIGHT_BOULEVARD_ID),plan=planNightShowdown(track);
const pose=(along,offset=0,state={})=>({x:plan.x+plan.fx*along+plan.sx*offset,z:plan.z+plan.fz*along+plan.sz*offset,index:plan.index,speed:14,lap:3,...state});
test('real mapped placement is deterministic and inside a clear straight, never a different circuit',()=>{
 assert.ok(plan);
 assert.deepEqual(planNightShowdown(track),plan);
 assert.equal(planNightShowdown({...track,id:'other'}),null);
 assert.ok(plan.index>track.points.length*.61&&plan.index<track.points.length*.85);
 for(const dx of [-5,-3,0,2]) for(const side of [-.85,0,.85]){
   const {x,z}=pose(dx,side);
   assert.ok(Math.min(courseClearance(track,x,z),waterClearance(x,z))>=.8);
 }
 const p=track.points[plan.index];assert.ok(Math.hypot(plan.x-p.x,plan.z-p.z)+.85<=p.width/2-.8);
});
test('final lap arms the cue; crossing forward earns one boost refill; retry resets',()=>{
 const event=createNightShowdown(plan);
 assert.equal(event.step(pose(-.30,0,{lap:2})),0);assert.equal(event.step(pose(.30,0,{lap:2})),0);
 assert.equal(event.status,'waiting');
 assert.equal(event.step(pose(-.25,0,{index:plan.index-12})),0);
 assert.equal(event.status,'ahead');
 event.step(pose(-.3));assert.equal(event.step(pose(.4)),24);assert.equal(event.status,'claimed');
 event.step(pose(-.3));assert.equal(event.step(pose(.4)),0);
 const retry=createNightShowdown(plan);assert.equal(retry.status,'waiting');
 retry.step(pose(-.3));assert.equal(retry.step(pose(.3)),24);
});
test('outside lane, reversing, teleporting, or retired cannot claim; passing marks a permanent miss',()=>{
 const event=createNightShowdown(plan);
 event.step(pose(-.3,1.20));assert.equal(event.step(pose(.3,1.20)),0);
 event.step(pose(.3));assert.equal(event.step(pose(-.3)),0);
 event.step(pose(-4));assert.equal(event.step(pose(4)),0);
 event.step(pose(-.3));assert.equal(event.step(pose(.3,0,{retired:true})),0);
 assert.equal(event.step(pose(7,0,{index:plan.index+3})),0);
 assert.equal(event.status,'missed');
 event.step(pose(-.3));assert.equal(event.step(pose(.3)),0);
});
