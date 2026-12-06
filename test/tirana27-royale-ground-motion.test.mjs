import assert from 'node:assert/strict';
import test from 'node:test';
import { stepRoyaleGroundMotion as step, ROYALE_CROUCH_DEPTH as depth } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleGroundMotion.mjs';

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
