import test from 'node:test';
import assert from 'node:assert/strict';
import {ROYALE_ORBIT,advanceRoyaleInsertion,createRoyaleInsertion,
  releaseRoyaleInsertion,sampleRoyaleInsertion,selectRoyaleDropTarget} from './royaleInsertion.mjs';

const flat={surface:()=>0,clearance:()=>true};
const sim=()=>({player:{},body:{},access:{execute:()=>true}});

test('the planned jump coordinates and countdown agree across slow, fast and irregular rendering',()=>{
  let expected;
  for(const times of [[1/30],[1/60],[.149,.017,.098]]) {
    const route=createRoyaleInsertion(flat);
    assert.ok(selectRoyaleDropTarget(route,.12,.5));
    let shot=sampleRoyaleInsertion(route);
    assert.equal(shot.dropSeconds,Math.ceil(route.releaseAt));
    for(let i=0;i<2500&&!shot.autoJump;i++)shot=advanceRoyaleInsertion(route,times[i%times.length]);
    assert.equal(route.elapsed,route.releaseAt);
    assert.equal(shot.dropSeconds,0);
    const s=sim();
    assert.ok(releaseRoyaleInsertion(route,s));
    expected??=s.player;
    assert.deepEqual(s.player,expected);
    assert.equal(s.access.parachute.target,route.target);
  }
});

test('a roof in the corridor blocks manual and timed release while the aircraft continues',()=>{
  let roof;
  const route=createRoyaleInsertion({...flat,surface:(x,z)=>roof&&Math.hypot(x-roof.x,z-roof.z)<9?150:0});
  assert.ok(selectRoyaleDropTarget(route,.12,.5));
  route.elapsed=route.releaseAt;
  const door=sampleRoyaleInsertion(route);
  assert.ok(door.autoJump&&door.canJump);
  roof={x:(door.x+route.target.x)/2,z:(door.z+route.target.z)/2};
  const blocked=sampleRoyaleInsertion(route),s=sim();
  assert.equal(blocked.inRange,false);
  assert.equal(blocked.canJump,false);
  assert.equal(blocked.autoJump,false);
  assert.equal(releaseRoyaleInsertion(route,s),false);
  assert.deepEqual(s.player,{});
  advanceRoyaleInsertion(route,.07);
  assert.ok(route.elapsed>route.releaseAt);
  roof=undefined;
  assert.ok(sampleRoyaleInsertion(route).autoJump);
  assert.ok(releaseRoyaleInsertion(route,s));
});

test('planning probes the nearest clear launch first and preserves the last viable pin',()=>{
  let probes=0;
  const route=createRoyaleInsertion({...flat,clearance:()=>{probes++;return true;}});
  probes=0;
  assert.ok(selectRoyaleDropTarget(route,.12,.5));
  assert.equal(probes,2); // standing point and best aircraft position
  const prior=route.target;
  assert.equal(selectRoyaleDropTarget(route,.99,.99),false);
  assert.equal(route.target,prior);
  route.elapsed=ROYALE_ORBIT.seconds;
  const s=sim();
  assert.ok(releaseRoyaleInsertion(route,s));
  assert.equal(s.access.parachute.target,undefined);
});
