import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, effects, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {
  arrestTime, liveContact, resistRepeat, respiteTime, stepContact, stepSurrender
} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';

const idle = { x:0, y:0, sprint:false, action:false };
const dt = 1/60;
function encounter(mode = 'story') {
  const s = begin(0,false,mode === 'story' ? null : preset(mode));
  s.nextEffect = Infinity;
  if (s.session) {
    const owner = s.session.crowd.agents[0];
    Object.assign(s.player, { x:owner.x, z:owner.z+.8 });
  } else s.player.z = s.contact.line + 1.78;
  step(s,{...idle,action:!!s.session},dt);
  assert.equal(s.contact.phase,'warn');
  assert.equal(s.contact.resistance,0);
  return s;
}

// Isolate just the contact clock when comparing rates and boundary ticks.
function frame(s, time = dt, tapped = false, held = false) {
  s.elapsed += time;
  s.resistTapped = tapped;
  s.resistHeld = held;
  if (s.session) {
    s.session.crowd.metrics.pushedId = -1;
    liveContact(s,time);
  } else stepContact(s,time,effects);
}

for (const mode of ['story','free','sandbox']) {
  test(mode+' accepts four paced presses or a deliberate hold and releases exactly one owner',()=>{
    for (const hold of [false,true]) {
      const s = encounter(mode), c = s.contact;
      const owner = (s.session?.crowd.agents ?? c.officers)[c.ownerId];
      for (let i=0;i<67;i++) step(s,idle,dt);
      const earlierRallies = s.events.filter(e=>e==='rally').length;
      assert.equal(c.phase,'reach');
      assert.ok(owner.duel.reach > 0);
      for (let i=0;i<=Math.round(3*resistRepeat/dt);i++) {
        step(s,{...idle,resistTap:hold ? i===0 : i%18===0,resistHeld:hold},dt);
        if (i === 1) assert.ok(c.resistance > 0 && c.resistance < .4);
        if (i === 53) assert.ok(c.resistance > .7 && c.resistance < 1);
      }
      assert.equal(c.respite,1);
      assert.equal(c.releasedId,owner.id);
      assert.equal(owner.duel.reach,0);
      assert.equal(c.risk,0);
      assert.equal(c.resistance,0);
      assert.equal(c.ownerId,-1);
      assert.equal(c.phase,'idle');
      assert.equal(s.outcome,'');
      assert.match(s.notice,/Broke free/);
      assert.equal(s.events.filter(e=>e==='rally').length,earlierRallies+1);
      for (let i=0;i<Math.round(respiteTime/dt);i++) {
        step(s,idle,dt);
        assert.equal(c.risk,0);
      }
      assert.equal(c.respite,0);
      assert.equal(c.releasedId,-1);
      step(s,idle,dt);
      if (s.session) assert.equal(c.risk,0);
      else assert.equal(c.phase,'warn');
    }
  });

  test(mode+' honors the arrest deadline even with stale input and decays partial effort',()=>{
    const s = encounter(mode);
    const c = s.contact;
    frame(s,dt,true);
    const first = c.resistance;
    assert.ok(first > 0 && first < .4);
    for (let i=0;i<60;i++) frame(s,dt,true);
    assert.ok(c.resistance > 0 && c.resistance < first);
    for (let i=62;i<Math.round(arrestTime/dt);i++) frame(s,dt,true);
    assert.equal(s.outcome,'arrested');
    assert.equal(c.risk,1);
    assert.equal(c.resistance,0);
    assert.equal(c.respite,0);
    assert.equal(s.events.filter(e=>e==='lose').length,1);
  });
}

test('hold repeats on simulation time at 30, 60 and 120 Hz and a stuck button cannot win twice',()=>{
  for(const fps of [30,60,120]) {
    const s=encounter(), c=s.contact;
    for(let i=0;i<Math.round(3*resistRepeat*fps);i++) frame(s,1/fps,false,true);
    assert.ok(c.resistance>.7 && !c.respite);
    frame(s,1/fps,false,true);
    assert.equal(c.respite,1);
    for(let i=0;i<Math.round((respiteTime+arrestTime)*fps);i++) frame(s,1/fps,false,true);
    assert.equal(s.outcome,'arrested');
    assert.equal(s.events.filter(e=>e==='rally').length,1);
  }
});

test('paused, cloned, interrupted and completed encounters cannot bank a later escape',()=>{
  for (const mode of ['story','free']) {
    const s = encounter(mode), c = s.contact;
    for (let i=0;i<28;i++) frame(s,dt,false,true);
    const copy = structuredClone(s);
    if (s.session) liveContact(s,0);
    else stepContact(s,0,effects);
    assert.deepEqual(s,copy);
    for (let i=0;i<28;i++) {
      frame(s,dt,false,true);
      frame(copy,dt,false,true);
    }
    assert.deepEqual(s,copy);
    assert.ok(c.respite > 0);
    if (!s.session) {
      stepSurrender(s,dt);
      assert.equal(c.respite,0);
      assert.equal(c.releasedId,-1);
    }
    const retry = encounter(mode);
    for (let i=0;i<28;i++) frame(retry,dt,false,true);
    assert.ok(retry.contact.resistance > .5);
    retry.player.x+=5;
    frame(retry);
    assert.equal(retry.contact.resistance,0);
    assert.equal(retry.contact.ownerId,-1);
    assert.equal(retry.contact.respite,0);
  }
});

test('an officer replacement and an isolated last-second press cannot produce a free escape',()=>{
  const s = encounter('free'), c = s.contact;
  const owner = s.session.crowd.agents[c.ownerId];
  for (let i=0;i<50;i++) frame(s,dt,false,true);
  assert.ok(c.resistance>.7);
  owner.id += 1000;
  frame(s,dt,false,true);
  assert.equal(owner.duel.reach,0);
  assert.equal(c.resistance,0);
  assert.equal(c.respite,0);
  assert.equal(c.phase,'idle');
  const late = encounter('story');
  for (let i=1;i<Math.round(arrestTime/dt)-1;i++) frame(late);
  frame(late,dt,true);
  assert.equal(late.outcome,'arrested');
  assert.equal(late.contact.respite,0);
});
