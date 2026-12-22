import test from 'node:test';import assert from 'node:assert/strict';
import {bowlingTurnWaypoints,createBowlingTurnTravel} from '../webapp/src/games/bowling-royale/bowlingTurnMotion.mjs';
const seats=[{point:[-4.077,.514,6.214],yaw:-2.980},{point:[-5.221,.514,5.762],yaw:2.226}];
const approach=[-.4,-.04,4.13];
test('sequential travel ends exactly seated then arrives standing at approach',()=>{
 for(const {point,yaw} of seats){
  const path=bowlingTurnWaypoints({pos:approach,yaw:Math.PI,sit:0},point,yaw,approach,true);
  const travel=createBowlingTurnTravel(path);let frame;
  for(let i=0;i<1200;i++){frame=travel.step(1/60);if(frame.done)break;}
  assert.ok(frame.done);assert.equal(frame.sit,1);assert.deepEqual(frame.pos,[point[0],-.04,point[2]]);
  const back=createBowlingTurnTravel(bowlingTurnWaypoints(frame,point,yaw,approach,false));
  for(let i=0;i<1200;i++){frame=back.step(1/60);if(frame.done)break;}
  assert.ok(frame.done);assert.equal(frame.sit,0);assert.deepEqual(frame.pos,approach);
 }
});
test('paths stay outside rack with quarter-m body envelope and avoid table footprint',()=>{
 for(const {point,yaw} of seats){
  const path=bowlingTurnWaypoints({pos:approach,yaw:Math.PI,sit:0},point,yaw,approach,true);
  const travel=createBowlingTurnTravel(path);
  for(let i=0;i<1200;i++){
   const f=travel.step(1/60),[x,,z]=f.pos;
   // A conservative .25m body radius and surveyed rack shell.
   assert.ok(!(x>-3.355-.25&&x<-2.625+.25&&z>2.095-.25&&z<5.55+.25),JSON.stringify(f));
   assert.ok(Math.hypot(x+4.28,z-4.21)>.68,JSON.stringify(f));
   if(f.done)break;
  }
 }
});
