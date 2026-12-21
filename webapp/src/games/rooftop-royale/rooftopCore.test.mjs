import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOFTOP_COURSES,createRooftopRun,startRooftopRun,tickRooftopRun,SKILL_STEP} from './rooftopCore.mjs';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function driver(p,course){
  const roof=course.roofs[p.roof],next=course.roofs[p.roof+1];
  const target=next&&(p.z>roof.end-4||!p.grounded)?next.x:roof.x;
  return {steer:clamp((target-p.x)*.76,-1,1),jump:!!(next&&p.grounded&&p.z>=roof.end-.7)};
}
test('all three fictional courses are finishable with two unique landing checkpoints',()=>{
  for(const {id} of ROOFTOP_COURSES){
    const state=createRooftopRun({mode:'career',courseId:id});
    tickRooftopRun(state,{jump:true});assert.equal(state.t,0);
    startRooftopRun(state);
    for(let i=0;i<2100&&state.status==='running';i++)tickRooftopRun(state,driver(state.player,state.course));
    assert.equal(state.status,'finished',id);assert.equal(state.result.courseId,id);
    assert.equal(state.result.checkpoints,2);assert.equal(state.result.totalCheckpoints,2);
    assert.equal(state.result.penalties,0);assert.equal(state.result.placement,null);
    assert.ok(state.result.seconds>9&&state.result.seconds<18);
    const terminal=state.result;tickRooftopRun(state,{jump:true});assert.equal(state.result,terminal);
  }
});
test('a missed jump restores the latest checkpoint and adds exactly one penalty',()=>{
  const s=createRooftopRun();startRooftopRun(s);
  while(s.player.checkpoints===0)tickRooftopRun(s,driver(s.player,s.course));
  while(s.player.falls===0)tickRooftopRun(s);
  assert.equal(s.player.checkpoint,1);assert.equal(s.player.roof,1);
  assert.equal(s.player.falls,1);assert.equal(s.player.checkpoints,1);
  assert.equal(s.player.reset,1);assert.ok(s.player.grounded);
});
test('the local rival clears skyline reproducibly using the same gap physics',()=>{
  const outcomes=[];
  for(let round=0;round<2;round++){
    const s=createRooftopRun({mode:'ai',courseId:'skyline'});startRooftopRun(s);
    for(let i=0;i<2000&&s.rival.finishedAt===null;i++)tickRooftopRun(s,{brake:true});
    assert.notEqual(s.rival.finishedAt,null);assert.equal(s.rival.falls,0);
    assert.equal(s.rival.checkpoints,2);outcomes.push(s.rival.finishedAt);
  }
  assert.equal(outcomes[0],outcomes[1]);
});
test('large/faulty frame deltas do not skip gaps and elapsed time is capped',()=>{
  const s=createRooftopRun();startRooftopRun(s);
  tickRooftopRun(s,{},Number.NaN);assert.equal(s.t,0);
  tickRooftopRun(s,{},600);assert.equal(s.t,SKILL_STEP);
  for(let i=0;i<4300&&s.status==='running';i++)tickRooftopRun(s,{});
  assert.equal(s.status,'timeout');assert.equal(s.result.seconds,s.course.limit);
});

test('a touch just after leaving a lip gets brief grace, never a double jump',()=>{
  const s=createRooftopRun();startRooftopRun(s);
  while(s.player.grounded)tickRooftopRun(s);
  tickRooftopRun(s,{jump:true});
  const vy=s.player.vy;
  assert.ok(vy>10);assert.equal(s.player.lipGrace,0);
  tickRooftopRun(s,{jump:true});
  assert.ok(s.player.vy<vy);
  for(let i=0;i<90&&s.player.roof===0;i++)tickRooftopRun(s);
  assert.equal(s.player.roof,1);assert.equal(s.player.falls,0);
});
