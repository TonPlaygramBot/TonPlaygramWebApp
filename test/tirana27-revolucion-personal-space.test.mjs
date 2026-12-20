import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { arrestTime, liveContact, warningTime } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { openContact } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const idle = {x:0,y:0};
const forward = {x:0,y:1};
function gathering(count = 30) {
  const s = begin(0,false,{...preset('free'),count});
  s.nextEffect = Infinity;
  return s;
}

for (const count of [30,60,100]) {
  test('a '+count+'-person gathering leaves space after a turn and closes in local waves',()=>{
    const s = gathering(count);
    const u = s.session;
    const marchers = s.duel.actors.filter(a=>a.faction === 'marcher');
    const officers = s.duel.actors.filter(a=>a.faction === 'police');
    const close = () => marchers.filter(a=>officers.some(b=>
      Math.hypot(a.x-b.x,a.z-b.z)<1.75
    )).length;
    s.duel.engaged = true;
    for (let i=0;i<180;i++) {
      step(s,idle,tick);
      if (i%15 === 0) assert.equal(close(),0);
    }
    assert.equal(s.contact.attendingId,-1);
    u.tension = 82;
    Object.assign(u.director,{event:'clash',age:0,duration:6});
    let peak = 0;
    for (let i=0;i<210;i++) {
      step(s,idle,tick);
      if (i%15 === 0) peak = Math.max(peak,close());
    }
    assert.ok(peak>0 && peak<.5*marchers.length);
    Object.assign(u.director,{event:'calm',age:0,duration:6});
    u.tension = 25;
    for (let i=0;i<180;i++) step(s,idle,tick);
    assert.equal(close(),0);
    assert.equal(s.contact.attendingId,-1);
  });
}

function near(unit) {
  const s = gathering();
  // Exercise all three unit types even though the third is now city-only.
  const a = s.duel.actors.find(a=>a.unit===(unit==='operacionalja'?'shqiponjat':unit));
  a.unit = unit;
  Object.assign(s.player,{x:a.x,z:a.z+.95});
  return {s,a,c:s.contact};
}

test('continuous forward contact offers a warning, a resist window and one outcome on the fixed clock',()=>{
  function replay(fps,resist) {
    const {s,a,c} = near('fnsh');
    const clock = fixedClock();
    const phases = [];
    for (let i=0;i<fps*4;i++) clock(1/fps,dt=>{
      const input = c.risk || c.respite || phases.length ? {...idle,resistHeld:resist} : forward;
      step(s,input,dt);
      if (!c.risk) return;
      assert.equal(c.ownerId,a.id);
      assert.ok(c.pressedIn && c.alert && a.balance>0);
      if (phases.at(-1)?.[0]!==c.phase) phases.push([c.phase,s.elapsed]);
    });
    assert.equal(s.events.filter(e=>e==='lineWarning').length,1);
    assert.equal(s.outcome,resist ? '' : 'arrested');
    assert.deepEqual(phases.map(f=>f[0]),resist ? ['warn','reach'] : ['warn','reach','hold']);
    assert.ok(phases[0][1]>=.42);
    return phases;
  }
  for (const resist of [false,true]) {
    const expected = replay(60,resist);
    for (const fps of [30,120]) assert.deepEqual(replay(fps,resist),expected);
  }
});

test('a sustained approach from spawn can finish or break free after the full warning',()=>{
  // Keep the live street and its scheduled events running. Previously the
  // first interruption routinely cancelled even an unopposed hold.
  // With the trucks up front use a row where the pair stays in reach
  // through the entire warning after the earlier water cue.
  const s = begin(0,false,{...preset('free'),seed:1});
  const c = s.contact;
  for (let i=0;i<300 && !c.risk;i++) step(s,forward,tick);
  assert.equal(c.phase,'warn');
  assert.ok(c.pressedIn && !c.contested);
  const owner = c.ownerId, started = s.elapsed - tick;
  for (let i=1;i<Math.ceil(warningTime/tick);i++) {
    assert.equal(c.phase,'warn');
    step(s,idle,tick);
  }
  assert.equal(c.phase,'reach');
  const escape = structuredClone(s);
  for (let i=0;i<120 && escape.contact.risk;i++) {
    step(escape,{...idle,resistHeld:true},tick);
  }
  assert.equal(escape.outcome,'');
  assert.equal(escape.contact.releasedId,owner);
  assert.ok(escape.contact.respite>0 && !escape.contact.risk);
  for (let i=0;i<120 && !s.outcome;i++) {
    assert.equal(c.ownerId,owner);
    step(s,idle,tick);
  }
  assert.equal(c.phase,'hold');
  assert.equal(s.outcome,'arrested');
  assert.ok(s.elapsed-started < arrestTime);
  assert.equal(s.events.filter(e=>e==='lose').length,1);
});

test('all three groups release on separation and a brief brush never starts a warning',()=>{
  for (const unit of ['fnsh','shqiponjat','operacionalja']) {
    const {s,a,c} = near(unit);
    for (let i=0;i<15;i++) step(s,forward,tick);
    for (let i=0;i<90;i++) step(s,idle,tick);
    assert.equal(c.ownerId,-1);
    assert.equal(a.playerPress,0);
    const next = near(unit);
    for (let i=0;i<90 && !next.c.risk;i++) step(next.s,forward,tick);
    assert.equal(next.c.ownerId,next.a.id);
    assert.equal(next.c.phase,'warn');
    next.s.player.z += 4;
    step(next.s,idle,tick);
    assert.equal(next.c.ownerId,-1);
    assert.ok(next.c.alertRest>0);
    assert.equal(next.a.duel.reach,0);
  }
});

test('interrupted movement cannot bank time for the next warning',()=>{
  const {s,a} = near('fnsh');
  for (let i=0;i<32;i++) step(s,forward,tick);
  assert.ok(a.playerPress>0 && !s.contact.risk);
  for (const interrupt of [
    t=>{t.session.camera.kind='overview';},
    t=>{t.session.director.event='calm';},
    t=>{t.duel.actors[a.id].duel.stun=.25;},
    t=>{t.player.level=1;}
  ]) {
    const t = structuredClone(s);
    interrupt(t);
    step(t,forward,tick);
    assert.equal(t.duel.actors[a.id].playerPress,0);
    assert.equal(t.contact.ownerId,-1);
  }
});

test('a held crowd contact belongs to one pair and is cancelled by an intervening surface',()=>{
  const s = gathering();
  const officer = s.duel.actors.find(a=>a.unit==='shqiponjat');
  const [a,b] = s.duel.actors.filter(a=>a.faction==='marcher');
  // Keep the poses in contact to isolate encounter timing from locomotion.
  function press(marcher,ticks) {
    for (let i=0;i<ticks;i++) {
      for (const other of s.duel.actors) other.visible = other===officer || other===marcher;
      Object.assign(officer,{x:0,z:-24,vx:0,vz:0,yaw:Math.PI});
      Object.assign(marcher,{x:0,z:-23.2,vx:0,vz:0});
      step(s,idle,tick);
    }
  }
  press(a,15);
  press(b,15);
  assert.equal(s.contact.attendingId,-1);
  assert.equal(officer.contactId,b.id);
  assert.ok(Math.abs(officer.contactTime-.25)<1e-6);
  // A continuous .36 second encounter qualifies on the 22nd tick even
  // if it falls between the crowd's six-tick decision intervals.
  press(b,6);
  assert.equal(s.contact.attendingId,-1);
  press(b,1);
  assert.equal(s.contact.attendingId,officer.id);
  assert.equal(s.contact.marcherId,b.id);
  assert.ok(s.contact.marcherRisk>0 && officer.paired && b.paired);
  s.duel.walls.push({minX:-2,maxX:2,minY:0,maxY:2,minZ:-23.6,maxZ:-23.6,material:'wall'});
  step(s,idle,tick);
  assert.ok(!officer.paired && !b.paired);
  assert.equal(s.contact.marcherRisk,0);
  assert.equal(s.contact.detained,0);
  assert.equal(openContact(s,officer,b),false);
  b.level = 3;
  assert.equal(openContact(s,officer,b),false);
  officer.level = 3;
  assert.equal(openContact(s,officer,b),true);
});

test('a nearer neighbour from a different encounter cannot inherit the contact on a surge',()=>{
  const s = gathering();
  const officer = s.duel.actors.find(a=>a.unit==='fnsh');
  const [other,partner] = s.duel.actors.filter(a=>a.faction==='marcher' && !a.helper);
  for (const actor of s.duel.actors) actor.visible = [officer,other,partner].includes(actor);
  Object.assign(officer,{x:0,z:-24,yaw:Math.PI});
  Object.assign(partner,{x:0,z:-23.2});
  Object.assign(other,{x:1.2,z:-24});
  step(s,idle,tick);
  assert.equal(officer.contactId,partner.id);
  // Collision resolution can change distances after sensing. A touch
  // flag on another passer-by alone is not evidence of a shared pair.
  Object.assign(other,{x:officer.x+.78,z:officer.z,touching:true});
  s.session.director.event='clash';
  s.session.crowd.tick=6;
  liveContact(s,tick);
  assert.equal(s.contact.attendingId,officer.id);
  assert.equal(s.contact.marcherId,partner.id);
  assert.ok(!other.paired);
});
