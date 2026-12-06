import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceRoyaleAuthoredGait as advance,sampleRoyaleAuthoredFoot as sample} from '../webapp/src/games/tiranastreets-november/street-career/royaleAuthoredGait.mjs';
const p=(motion,side)=>sample(motion,side,0,1,{set:(...xyz)=>xyz});
const diff=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
test('repeated direction changes through walk/jog/sprint and crouch do not snap the authored feet',()=>{
 let current={kind:'walk',phase:.20,mix:1,weight:1};
 for(const [speed,crouch,sprint] of [[3.36,false,false],[3.36,false,false],[3.34,false,false],[3.36,false,false],[10.7,false,true],[2,true,false],[3.34,false,false]]){
  const before=current;
  current=advance(current,speed,crouch,sprint,1/60);
  if(before.kind===current.kind)continue;
  for(const side of ['left','right']){
   const prior={...before,phase:current.phase};
   const jump=diff(p(prior,side),p(current,side));
   assert.ok(jump<.09,`${before.kind} -> ${current.kind}, ${side}: ${jump} m`);
  }
 }
});
test('a completed blend yields the exact destination clip',()=>{
 let current={kind:'walk',phase:.20,mix:1,weight:1};
 for(let i=0;i<10;i++)current=advance(current,5,false,false,1/60);
 assert.equal(current.mix,1);
 for(const side of ['left','right'])assert.deepEqual(p(current,side),p({kind:'jog',phase:current.phase,mix:1},side));
});
