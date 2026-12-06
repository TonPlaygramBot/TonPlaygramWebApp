import assert from 'node:assert/strict';
import test from 'node:test';
import { stepRoyaleGroundMotion as step, stepRoyaleWeightTransfer as transfer, ROYALE_CROUCH_DEPTH as depth } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleGroundMotion.mjs';

test('Royale actors ease in, ease out and settle into visible stances', () => {
  const enter=step(0,'cover',1/60);
  assert(enter>0 && enter<.25);
  const exit=step(enter,'walk',1/60);
  assert(exit>0 && exit<enter);
  let low=enter, upright=exit;
  for(let i=0;i<60;i++){low=step(low,'crouch',1/60);upright=step(upright,'idle',1/60);}
  assert.equal(low,1);
  assert.equal(upright,0);
});
test('crouch tracks render elapsed time independently of 30 or 60 FPS', () => {
  for(const anim of ['cover','run']){
    const start=anim==='cover'?0:1;
    const at30=step(start,anim,1/30);
    const at60=step(step(start,anim,1/60),anim,1/60);
    assert(Math.abs(at30-at60)<1e-12);
  }
});
test('late-loaded and resumed models adopt the correct stance immediately', () => {
  assert.equal(step(0,'crouch',0,true),1);
  assert.equal(step(1,'idle',0,true),0);
  assert.equal(step(1,'run',Number.NaN),1);
  assert.equal(step(1,'cover',-1),1);
  assert.equal(step(.5,'cover',3),step(.5,'cover',.25));
  assert.equal(depth,.30);
});

test('visual momentum follows facing and reverses on direction changes, then settles',()=>{
 const out={pitch:0,roll:0};
 transfer(out,0,5,0,.05);
 assert.ok(out.pitch>0&&out.pitch<.08&&out.roll===0);
 for(let i=0;i<24;i++)transfer(out,0,5,Math.PI/2,1/60);
 assert.ok(Math.abs(out.pitch)<.001&&out.roll>.1);
 for(let i=0;i<24;i++)transfer(out,0,-5,Math.PI/2,1/60);
 assert.ok(out.roll<-.1);
 for(let i=0;i<32;i++)transfer(out,0,0,0,1/60);
 assert.ok(Math.abs(out.roll)<.001);
});
test('momentum is bounded, frame-rate independent and reset on spawn, resume and elimination',()=>{
 const a={pitch:0,roll:0},b={pitch:0,roll:0};
 transfer(a,30,30,0,1/30);
 transfer(b,30,30,0,1/60);transfer(b,30,30,0,1/60);
 assert.ok(Math.abs(a.pitch-b.pitch)<1e-12&&Math.abs(a.roll-b.roll)<1e-12);
 assert.ok(Math.abs(a.pitch)<.086&&Math.abs(a.roll)<.115);
 transfer(a,NaN,Infinity,NaN,.2,true);
 assert.deepEqual(a,{pitch:0,roll:0});
});
