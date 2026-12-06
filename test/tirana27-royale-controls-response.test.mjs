import test from 'node:test';
import assert from 'node:assert/strict';
import {createBody,stepMotor,MOTOR,ROYALE_FOOT_MOTION} from '../webapp/src/games/tiranastreets-november/street-career/playerCore.mjs';
import {streetOpticalBlend} from '../webapp/src/games/tiranastreets-november/street-career/streetOpticalView.mjs';

const dt=1/60,noop=()=>{};
const floor={clearance:()=>true,surface:()=>.08,move(p,x,z){p.x+=x;p.z+=z;}};
function motor(mode,options={}){
 const player={x:0,z:0},body=Object.assign(createBody(),options),state={mode,elapsed:0};
 const apply=(frames,y,fast=false)=>{
  for(let i=0;i<frames;i++){state.elapsed+=dt;stepMotor(state,player,body,{x:0,y,yaw:0,pitch:0,fast},dt,floor,noop,noop);}
 };
 return {player,body,apply};
}
test('Royale foot controls accelerate sooner, move faster, and stop sooner without changing Career',()=>{
 const royale=motor('royale-local-3d'),career=motor('street-career');
 royale.apply(8,1);career.apply(8,1);
 assert.ok(royale.player.speed>1.45*career.player.speed);
 royale.apply(52,1);career.apply(52,1);
 assert.ok(Math.abs(royale.player.speed-ROYALE_FOOT_MOTION.run)<1e-9);
 assert.ok(Math.abs(career.player.speed-MOTOR.run)<1e-9);
 royale.apply(11,0);career.apply(11,0);
 assert.equal(royale.player.speed,0);
 assert.ok(career.player.speed>0);
});
test('Royale keeps the existing crouch and aim sprint restrictions',()=>{
 const sprint=motor('royale-local-3d'),aim=motor('royale-local-3d',{aim:true}),low=motor('royale-local-3d',{crouchWanted:true});
 sprint.apply(60,1,true);aim.apply(60,1,true);low.apply(60,1,true);
 assert.ok(Math.abs(sprint.player.speed-ROYALE_FOOT_MOTION.sprint)<1e-9);
 assert.ok(Math.abs(aim.player.speed-ROYALE_FOOT_MOTION.run)<1e-9);
 assert.ok(Math.abs(low.player.speed-MOTOR.crouch)<1e-9);
});
test('the same zoom target settles faster and consistently at 30 and 60 FPS',()=>{
 function ease(hz,time,quick){
  let remaining=1;for(let i=0;i<hz*time;i++)remaining*=1-streetOpticalBlend(1/hz,quick);
  return remaining;
 }
 assert.ok(ease(60,.1,true)<.1);
 assert.ok(ease(60,.1,false)>.25);
 assert.ok(Math.abs(ease(60,.1,true)-ease(30,.1,true))<1e-10);
});
