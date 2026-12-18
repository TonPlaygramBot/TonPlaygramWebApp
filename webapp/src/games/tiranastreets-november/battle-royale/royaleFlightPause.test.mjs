import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceRoyaleInsertion,createRoyaleInsertion,releaseRoyaleInsertion,selectRoyaleDropTarget} from './royaleInsertion.mjs';

const world={surface:()=>0,clearance:()=>true};

test('a suspended flight freezes the route and pinned auto-jump until explicit resume',()=>{
 const route=createRoyaleInsertion(world);
 for(let i=0;i<12;i++)advanceRoyaleInsertion(route,.1);
 assert.equal(selectRoyaleDropTarget(route,.76,.28),true);
 const target=route.target,releaseAt=route.releaseAt,elapsed=route.elapsed;
 route.suspended=true;
 for(let i=0;i<300;i++){
  const frame=advanceRoyaleInsertion(route,.1);
  assert.equal(frame.suspended,true);
  assert.equal(frame.canJump,false);
  assert.equal(frame.autoJump,false);
 }
 assert.equal(route.elapsed,elapsed);
 assert.equal(route.target,target);
 assert.equal(route.releaseAt,releaseAt);
 assert.equal(selectRoyaleDropTarget(route,.5,.5),false);
 assert.equal(releaseRoyaleInsertion(route,{player:{}}),false);
 route.suspended=false;
 let frame=advanceRoyaleInsertion(route,.1);
 for(let i=0;i<350&&!frame.autoJump;i++)frame=advanceRoyaleInsertion(route,.1);
 assert.equal(frame.autoJump,true);
 assert.equal(route.elapsed,releaseAt);
 const dest={player:{},body:{},access:{execute(){this.parachute.open=true;return true;}}};
 assert.equal(releaseRoyaleInsertion(route,dest),true);
 assert.equal(dest.access.parachute.target,target);
 assert.equal(releaseRoyaleInsertion(route,dest),false);
});
