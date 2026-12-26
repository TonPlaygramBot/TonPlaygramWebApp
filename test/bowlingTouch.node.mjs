import {strict as a} from 'node:assert';
import test from 'node:test';
import { bowlingLaunchPercent, startBowlingTouch, moveBowlingTouch, finishBowlingTouch } from '../webapp/src/games/bowling-royale/bowlingTouch.mjs';
import { simulateBowlingRoll } from '../webapp/src/games/bowling-royale/bowlingCore.mjs';
const portrait={left:12,top:155,width:366,height:566}, landscape={left:10,top:67,width:500,height:304};
const p=(x,y,t,pointerId=4,pointerType='touch')=>({x,y,t,pointerId,pointerType,isPrimary:true});
function throwShot(box,{side=0,bow=0,duration=155}={}){
 const x=box.left+box.width/2,y=box.top+box.height*.88,rise=box.height*.42;
 const g=startBowlingTouch(p(x,y,10),box);
 for(let n=1;n<=7;n++){
   const f=n/8;
   moveBowlingTouch(g,p(x+side*f+bow*4*f*(1-f),y-rise*f,10+duration*f));
 }
 return finishBowlingTouch(g,p(x+side,y-rise,10+duration),box)?.shot;
}
test('fast swipe and slower release remain distinct in both mobile orientations',()=>{
 for(const box of [portrait,landscape]){
  const fast=throwShot(box),slow=throwShot(box,{duration:490});
  a.equal(fast.aim,0);a.equal(fast.spin,0);a.ok(fast.power>slow.power+.08);
  a.ok(simulateBowlingRoll(fast).knockedCount>0);
 }
});
test('linear diagonal selects aim while a curved path applies signed hook',()=>{
 a.ok(throwShot(portrait,{side:30}).aim>0);
 a.equal(throwShot(portrait,{side:30}).spin,0);
 a.ok(throwShot(portrait,{bow:24}).spin<-.6);
 a.ok(throwShot(portrait,{bow:-24}).spin>.6);
});
test('horizontal drag places the ball and downward/short travel does not release',()=>{
 const g=startBowlingTouch(p(195,640,10),portrait);
 a.ok(moveBowlingTouch(g,p(276,639,90)).start>.5);
 a.ok(finishBowlingTouch(g,p(276,639,100),portrait).placement>.5);
 a.equal(finishBowlingTouch(startBowlingTouch(p(195,640,10),portrait),p(195,663,100),portrait).shot,undefined);
 a.equal(finishBowlingTouch(startBowlingTouch(p(195,640,10),portrait),p(195,620,100),portrait)?.shot,undefined);
});
test('rejects mouse, nonprimary touch, upper lane, competing pointers, rotation and stale lifts',()=>{
 a.equal(startBowlingTouch(p(195,640,10,4,'mouse'),portrait),null);
 a.equal(startBowlingTouch({...p(195,640,10),isPrimary:false},portrait),null);
 a.equal(startBowlingTouch(p(195,305,10),portrait),null);
 let g=startBowlingTouch(p(195,640,10),portrait);
 a.equal(finishBowlingTouch(g,p(195,390,150,8),portrait),null);
 a.equal(finishBowlingTouch(g,p(195,390,150),landscape),null);
 moveBowlingTouch(g,p(195,445,125));
 a.equal(finishBowlingTouch(g,p(195,445,410),portrait),null);
});

test('an upward swipe stays playable when a 3D frame delivers sparse touch samples',()=>{
 const x=195,y=640;
 const sw=()=>{const g=startBowlingTouch(p(x,y,10),portrait);for(const [t,v] of [[172,599],[379,558],[584,517],[807,476],[1050,435],[1302,394],[1720,353]])moveBowlingTouch(g,p(x,v,t));return g};
 a.ok(finishBowlingTouch(sw(),p(x,353,2180),portrait)?.shot);
 a.equal(finishBowlingTouch(sw(),p(x,353,2400),portrait),null);
});

test('lifting after placement and starting from the launch marker keeps both left and right throws',()=>{
 for(const box of [portrait,landscape]){
   const {left,top,width,height}=box;
   for(const fraction of [.17,.33,.5,.67,.83]){
     const y=top+height*.85,x=left+fraction*width;
     const placement=startBowlingTouch(p(left+width*.5,y,10),box);
     moveBowlingTouch(placement,p(x,y,60));
     const {placement:chosen}=finishBowlingTouch(placement,p(x,y,75),box);
     const markerX=left+width*bowlingLaunchPercent(chosen)/100;
     a.ok(Math.abs(markerX-x)<1e-9);
     const armed=startBowlingTouch(p(markerX,y,150),box);
     moveBowlingTouch(armed,p(markerX,y-height*.32,220));
     const shot=finishBowlingTouch(armed,p(markerX,y-height*.39,250),box).shot;
     a.ok(Math.abs(shot.start-chosen)<1e-9);
     a.ok(Math.abs(shot.aim-chosen*.616)<1e-9);
   }
 }
});
