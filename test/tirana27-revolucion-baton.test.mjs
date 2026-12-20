import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {liveContact,resetLiveContact} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import {commandArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {batonFrame} from '../webapp/src/games/tiranastreets-november/revolucion/officerBaton.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const idle = {x:0,y:0};
function street() {
  const s = begin(0,false,preset('free'));
  const a = s.duel.actors[0];
  s.nextEffect = Infinity;
  Object.assign(s.player,{x:a.x,z:a.z+.85});
  return s;
}

function exchange() {
  const s = street();
  for (const cmd of [{type:'select',kind:'pad'},{type:'down'},{type:'up'}]) commandArcade(s,cmd);
  for (let i=0;i<280 && s.contact.baton.age<0;i++) step(s,idle,tick);
  assert.equal(s.contact.baton.ownerId,0);
  assert.equal(s.contact.baton.age,0);
  return s;
}

test('a confirmed Free Protest exchange plays three separate swings in sync with the rig, then one arrest',()=>{
  const start = exchange();
  function replay(hz) {
    const s = structuredClone(start), c = s.contact, b = c.baton;
    const health = s.duel.player.health;
    const clock = fixedClock(), impacts = [];
    for (let i=0;i<hz*4;i++) clock(1/hz,dt=>{
      const prior = b.count;
      step(s,idle,dt);
      if (prior !== b.count) {
        assert.equal(b.count,prior+1);
        assert.ok(Math.abs(b.age-b.wind-.5*b.active)<1e-7);
        const pose = batonFrame({},b,false);
        assert.ok(pose.show>.99 && pose.z<-.55);
        assert.ok(s.feedback.contact>0 && !s.feedback.blocked);
        impacts.push(s.elapsed);
      }
      if (b.age>=0) {
        assert.equal(c.ownerId,0);
        assert.equal(s.duel.actors[0].duel.action,null);
        assert.equal(s.duel.actors[0].duel.reach,0);
        assert.equal(c.tug,0);
        assert.equal(s.outcome,'');
        assert.equal(s.duel.player.stun,0);
      }
    });
    assert.equal(b.count,3);
    assert.equal(impacts.length,3);
    assert.ok(impacts[1]-impacts[0]>.9 && impacts[2]-impacts[1]>.9);
    assert.equal(s.duel.player.health,health);
    assert.equal(s.outcome,'arrested');
    assert.equal(s.events.filter(e=>e==='lose').length,1);
    return impacts;
  }
  const expected = replay(60);
  for (const hz of [30,120]) assert.deepEqual(replay(hz),expected);
});

test('a guard, sidestep or dodge during a committed swing breaks contact and clears its count',()=>{
  const start = exchange();
  for (let i=0;i<80;i++) step(start,idle,tick);
  assert.equal(start.contact.baton.count,1);
  for (const why of ['guard','dodge','side','distance','wall','level','stun','evac','knockedOut','fallingBack','calm','reset']) {
    const s = structuredClone(start), a = s.duel.actors[0], c = s.contact, p = s.player;
    if (why==='guard') s.session.guard = true;
    if (why==='dodge') s.session.dash = .1;
    if (why==='side') Object.assign(p,{x:a.x+.63,z:a.z+.86});
    if (why==='distance') Object.assign(p,{x:a.x,z:a.z+1.33});
    if (why==='level') a.level = .45;
    if (why==='stun') a.duel.stun = .2;
    if (why==='calm') s.session.director.event = 'calm';
    if (why==='wall') {
      const z = (p.z+a.z)/2;
      s.duel.walls.push({minX:-9,maxX:9,minY:0,maxY:2,minZ:z,maxZ:z,material:'wall'});
    }
    if (['evac','knockedOut','fallingBack'].includes(why)) a[why] = true;
    if (why==='reset') resetLiveContact(s);
    for (let i=0;i<6 && c.ownerId>=0;i++) liveContact(s,tick);
    assert.equal(c.ownerId,-1,why);
    assert.equal(c.baton.count,0,why);
    assert.equal(c.baton.age,-1,why);
    assert.equal(s.outcome,'',why);
    if (why==='guard') assert.ok(s.feedback.blocked && c.respite);
  }
});

test('resistance activates the swing only in Free Protest and the accessible hold can still win',()=>{
  const s = street(), c = s.contact;
  step(s,{...idle,action:true},tick);
  const passive = structuredClone(s);
  for (let i=0;i<52;i++) step(s,{...idle,resistHeld:true},tick);
  assert.ok(c.baton.age>=0);
  const frozen = structuredClone(s);
  liveContact(s,0);
  assert.deepEqual(s,frozen);
  for (let i=0;i<6;i++) step(s,{...idle,resistHeld:true},tick);
  assert.ok(c.respite>0 && !c.risk);
  assert.equal(c.baton.ownerId,-1);
  for (let i=0;i<200;i++) step(passive,idle,tick);
  assert.equal(passive.contact.baton.count,0);
  assert.equal(passive.outcome,'arrested');
});
