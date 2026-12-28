import assert from 'node:assert/strict';
import test from 'node:test';
import {PerspectiveCamera,Vector3} from 'three';
import {begin} from './campaign.mjs';
import {preset} from './session.mjs';
import {stepSupportKart,rubberFocus} from './supportKart.mjs';
import {toWorld} from './cityWalk.mjs';
import {fixedStepBudget} from '../shared/frameBudget.mjs';
import {frameIncomingRound,incomingRound,roundClock} from '../street-career/city/rubberRoundPresentation.mjs';

function approach(career=true) {
  const s=begin(0,false,{...preset('free'),career});
  for(const a of s.duel.actors) a.hidden=true;
  for(const a of s.session.field.press.crew) a.hidden=true;
  Object.assign(s.duel.actors.find(a=>a.unit==='fnsh'),{x:0,z:-12,hidden:false});
  Object.assign(s.player,{x:4.29,z:-6});
  const step=()=>{s.elapsed+=1/60;stepSupportKart(s,1/60);};
  step();
  s.duel.player.action={id:1,kind:'chalk',phase:'active',spent:true};
  step();
  s.duel.player.action=null;
  const k=s.session.field.supportKarts.find(k=>k.kind==='rubber');
  for(let i=0;i<80 && !k.round.active;i++) step();
  assert.ok(k.round.active);
  assert.ok(k.round.life>.24);
  if(career){
    assert.deepEqual(k.round.focus?.point,toWorld(s.tour.district,k.round));
    assert.equal(k.round.focus?.remaining,k.round.life);
  }else assert.equal(k.round.focus,null);
  return {s,march:{joined:true,state:s},step,k,r:k.round};
}

test('Career close-up tracks the swept black round through one real hit at 30, 60 and 120 Hz',()=>{
  for (const hz of [30,60,120]) {
    const {s,march,step,r}=approach();
    const camera=new PerspectiveCamera(74,390/844,.15,600);
    const free={clearance:()=>true,clear:()=>true};
    let left=0, slowed=0, contact=0;
    for(let i=0;i<hz*2;i++) {
      const focus=incomingRound(march,'solo',false);
      const dt=roundClock(focus,1/hz);
      if (dt<1/hz) slowed+=1/hz;
      if (focus) {
        if (focus.impactUntil) {
          contact++;
          assert.equal(r.active,false);
          assert.equal(dt,1/hz);
        }
        assert.deepEqual(focus.point,toWorld(s.tour.district,r));
        assert.ok(frameIncomingRound(camera,focus,free));
        camera.updateMatrixWorld();
        const ndc=new Vector3().copy(focus.point).project(camera);
        assert.ok(Math.hypot(ndc.x,ndc.y)<1e-6 && Math.abs(ndc.z)<1);
      }
      const budget=fixedStepBudget(left,dt);
      left=budget.remainder;
      for (let j=0;j<budget.steps;j++) step();
    }
    assert.equal(s.events.filter(e=>e==='hit').length,1);
    assert.ok(slowed>.8 && slowed<1.65 && contact>0, String(slowed));
    assert.equal(incomingRound(march,'solo',false),null);
    assert.equal(camera.fov,74);
    assert.equal(r.focus,null);
  }
});

test('no focus outside Career, in reduced motion, after a dodge, or through a wall',()=>{
  const {march,s,r,step}=approach();
  const focus=incomingRound(march,'solo',false);
  assert.ok(focus);
  assert.equal(incomingRound(march,'solo',true),null);
  assert.equal(incomingRound(march,'royale-local-3d',false),null);
  assert.equal(incomingRound(march,'online',false),null);
  assert.equal(incomingRound({...march,joined:false},'solo',false),null);
  const camera=new PerspectiveCamera();
  assert.equal(frameIncomingRound(camera,focus,{clearance:()=>true,clear:()=>false}),false);
  assert.equal(camera.position.length(),0);
  s.duel.walls.push({minX:-7,maxX:7,minY:0,maxY:4,minZ:-8.1,maxZ:-8,material:'wall'});
  assert.equal(rubberFocus(s,r),null);
  s.duel.walls.pop();
  s.player.x+=2;
  step();
  assert.equal(incomingRound(march,'solo',false),null);
  for(let i=0;i<30;i++) step();
  assert.ok(!s.events.includes('hit'));
  assert.equal(approach(false).r.focus,null);
});
