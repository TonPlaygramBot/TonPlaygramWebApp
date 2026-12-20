import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { begin } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { liveContact, warningTime } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { pepperExposure, stepResponse } from '../webapp/src/games/tiranastreets-november/revolucion/playerResponse.mjs';
import { sprayTiming } from '../webapp/src/games/tiranastreets-november/revolucion/sprayTiming.mjs';

function encounter(gear) {
  const s=begin(0,false,preset('free'));
  if (gear) s.equipped[gear]=true;
  const officer=s.session.crowd.agents.find(a=>a.unit==='fnsh');
  Object.assign(s.player,{x:officer.x,z:officer.z+.88});
  s.session.crowd.metrics.pushedId=officer.id;
  return {s,officer,jet:s.contact.pepper};
}
function run(s,frames) {
  for(let i=0;i<frames;i++) {
    s.elapsed+=tick;
    liveContact(s,tick);
    s.session.crowd.metrics.pushedId=-1;
    stepResponse(s,tick);
  }
}
const hit=Math.ceil(warningTime/tick);

test('one close spray raises, emits and lowers on its owner clock; sight returns after separation',()=>{
  const {s,officer,jet}=encounter();
  run(s,hit-3);
  assert.equal(jet.ownerId,officer.id);
  assert.ok(jet.age<0 && jet.age>=-sprayTiming.raise);
  assert.equal(s.feedback.pepperAge,-1);
  run(s,3);
  assert.ok(jet.age>=0 && jet.age<tick);
  assert.ok(Math.abs(jet.range-.88)<1e-6);
  run(s,18);
  assert.ok(jet.age<sprayTiming.emit);
  assert.equal(s.feedback.pepper,1);
  assert.equal(s.feedback.veil,0);
  run(s,9);
  assert.ok(jet.age>sprayTiming.emit);
  run(s,12);
  assert.equal(jet.ownerId,-1);
  s.player.x+=4;
  run(s,1);
  assert.equal(s.contact.ownerId,-1);
  assert.ok(s.feedback.pepper>.9);
  run(s,35);
  assert.ok(s.feedback.pepper>0 && s.feedback.pepper<.7);
  run(s,40);
  assert.equal(s.feedback.pepper,0);
  assert.equal(s.events.filter(e=>e==='disoriented').length,1);
});

test('mask and full helmet prevent sight loss while the jet still fires; goggles shorten it',()=>{
  for (const gear of ['mask','motorbike','goggles','helmet']) {
    const {s,officer,jet}=encounter(gear);
    run(s,hit+10);
    assert.equal(jet.ownerId,officer.id);
    if (gear==='goggles') {
      assert.ok(s.feedback.pepper>0 && s.feedback.pepper<.6);
      run(s,30);
      assert.equal(s.feedback.pepper,0);
    } else if (gear==='helmet') {
      assert.ok(s.feedback.pepper>0);
      s.equipped.mask=true;
      run(s,1);
      assert.equal(s.feedback.pepper,0);
    } else {
      assert.equal(s.feedback.pepperAge,-1);
      assert.equal(s.feedback.pepper,0);
    }
  }
});

test('breaking reach, a wall, a braced guard or a baton interrupts preparation without spraying',()=>{
  for (const reason of ['gap','wall','guard','baton']) {
    const {s,officer:a,jet}=encounter();
    run(s,hit-4);
    assert.equal(jet.ownerId,a.id);
    const z=(a.z+s.player.z)/2;
    if (reason==='wall') s.duel.walls.push({minX:-10,maxX:10,minZ:z,maxZ:z,minY:0,maxY:2,material:'wall'});
    if (reason==='gap') s.player.z+=3;
    if (reason==='guard') s.session.guard=true;
    if (reason==='baton') s.contact.baton.assault=true;
    run(s,12);
    assert.equal(jet.ownerId,-1,reason);
    assert.equal(s.feedback.pepperAge,-1,reason);
    assert.ok(!s.events.includes('disoriented'),reason);
  }
});

test('identical sight at different frame rates, no replay during recovery, pause and clean restart',()=>{
  function replay(rate) {
    const {s}=encounter(), clock=fixedClock(), samples=[];
    s.contact.distress=.9;
    stepResponse(s,tick);
    assert.equal(s.feedback.pepper,0);
    pepperExposure(s);
    for(let i=0;i<3*rate;i++) clock(1/rate,dt=>{
      if (samples.length===65) pepperExposure(s);
      stepResponse(s,dt);
      samples.push(s.feedback.pepper);
    });
    assert.equal(s.feedback.pepperAge,-1);
    return samples;
  }
  const baseline=replay(60);
  for(const rate of [15,30,120]) assert.deepEqual(replay(rate),baseline);
  const {s,jet}=encounter();
  run(s,hit+12);
  const frozen=structuredClone([jet,s.feedback]);
  liveContact(s,0);
  stepResponse(s,0);
  assert.deepEqual([jet,s.feedback],frozen);
  const fresh=encounter();
  assert.equal(fresh.jet.ownerId,-1);
  assert.equal(fresh.s.feedback.pepperAge,-1);
});

test('the independent officer mist animation only affects sight on an unprotected hit',()=>{
  for (const protection of ['bare','mask','guard']) {
    const s=begin(0,false,{...preset('free'),tension:78});
    const officer=s.duel.actors.find(a=>a.unit==='fnsh');
    for (const actor of s.duel.actors) actor.visible=actor===officer;
    Object.assign(s.player,{x:officer.x,z:officer.z+1.2});
    s.session.tension=62;
    s.duel.engaged=true;
    s.equipped.mask=protection==='mask';
    for(let i=0;i<160 && !s.duel.last;i++) {
      s.elapsed+=tick;
      if (protection==='guard' && officer.duel.action) s.session.guard=true;
      liveContact(s,tick);
      finishArcade(s,tick);
      stepResponse(s,tick);
    }
    assert.equal(s.duel.last?.variant,'mist');
    assert.equal(s.duel.last.target,-1);
    assert.equal(s.duel.last.result,protection==='guard' ? 'blocked' : 'hit');
    assert.equal(s.contact.pepper.ownerId,-1);
    stepResponse(s,.33);
    assert.equal(s.feedback.pepper,protection==='bare' ? 1 : 0);
  }
});
