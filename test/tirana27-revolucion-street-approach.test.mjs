import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { liveContact, warningTime, respiteTime } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';

const idle = { x:0, y:0 };
function street(unit, tension = 78, gap = 2.55) {
  const s = begin(0, false, { ...preset('free'), district:2, tension });
  s.nextEffect = Infinity;
  // Model the city-only unit in isolation using a support slot.
  const a = s.duel.actors.find(actor => actor.unit === (unit === 'operacionalja' ? 'shqiponjat' : unit));
  a.unit = unit;
  for (const actor of s.duel.actors) actor.visible = actor === a;
  Object.assign(s.player, { x:a.x, z:a.z + gap });
  return { s, a, c:s.contact };
}

test('all three groups walk into contact before the shared warning, reach and escape window', () => {
  for (const unit of ['fnsh', 'shqiponjat', 'operacionalja']) {
    const {s,a,c} = street(unit);
    step(s,idle,tick);
    assert.equal(c.approachId,a.id,unit);
    for (let i=0; i<90 && c.approachId >= 0; i++) {
      assert.equal(c.ownerId,-1);
      assert.equal(c.risk,0);
      assert.equal(a.duel.reach,0);
      step(s,idle,tick);
    }
    assert.equal(c.ownerId,a.id);
    assert.equal(c.phase,'warn');
    assert.ok(Math.hypot(s.player.x-a.x,s.player.z-a.z)<1.45);
    for (let i=0; i<Math.floor(warningTime/tick)-1; i++) step(s,idle,tick);
    assert.equal(c.phase,'warn');
    step(s,idle,tick);
    assert.equal(c.phase,'reach');
    assert.ok(Math.hypot(s.player.x-a.x,s.player.z-a.z)<=1.24);
    for (let i=0; i<75 && c.ownerId>=0; i++) step(s,{...idle,resistHeld:true},tick);
    assert.equal(c.ownerId,-1);
    assert.equal(a.duel.reach,0);
    assert.ok(c.respite>0);
    assert.equal(s.outcome,'');
  }
});

test('at elevated local tension a sustained push gets a quicker warning, a bystander remains free', () => {
  function warning(tension,forward) {
    const {s,a,c} = street('shqiponjat',tension,.95);
    for (let i=0; i<60 && !c.risk; i++) step(s,{x:0,y:forward},tick);
    return {duration:a.playerPress, pressed:c.pressedIn, risk:c.risk};
  }
  const quiet = warning(48,1), busy = warning(64,1);
  assert.ok(quiet.pressed && busy.pressed);
  assert.ok(quiet.duration >= .42 && busy.duration >= .28 && busy.duration < quiet.duration);
  assert.equal(warning(64,0).risk,0);
});

test('a reservation survives a nearer neighbour, its timeout never transfers during relocation', () => {
  const {s,a,c} = street('fnsh');
  const b = s.duel.actors.find(actor => actor.unit === 'shqiponjat');
  step(s,idle,tick);
  assert.equal(c.approachId,a.id);
  Object.assign(b,{x:a.x+.25,z:a.z+.5,visible:true});
  liveContact(s,1.7);
  assert.equal(c.approachId,a.id);
  assert.equal(c.risk,0);
  a.relocating = true;
  liveContact(s,.15);
  assert.equal(c.approachId,b.id);
  assert.equal(c.approachTime,.15);
  assert.equal(c.alertRest,0);
  // Neither elapsed time nor priority can turn an out-of-range walker
  // into a warning. Release the slot and reset the deadline.
  b.z = s.player.z - 3.1;
  liveContact(s,tick);
  assert.equal(c.approachId,-1);
  assert.equal(c.approachTime,0);
  assert.equal(c.risk,0);
});

test('relocation cancels a reach and rejects a stale push and a pending crowd pair', () => {
  const {s,a,c} = street('operacionalja',78,1);
  step(s,idle,tick);
  liveContact(s,warningTime);
  assert.ok(a.duel.reach>0);
  a.relocating = true;
  liveContact(s,tick);
  assert.equal(c.ownerId,-1);
  assert.equal(c.risk,0);
  assert.equal(a.duel.reach,0);
  assert.equal(c.alertRest,respiteTime);
  const {crowd} = s.session;
  crowd.metrics.pushedId = a.id;
  liveContact(s,tick);
  assert.equal(c.ownerId,-1);
  const p = crowd.agents.find(actor => actor.faction === 'marcher' && !actor.helper);
  Object.assign(p,{x:a.x,z:a.z+.8,visible:true,paired:true});
  a.paired = true;
  Object.assign(c,{attendingId:a.id,marcherId:p.id,marcherRisk:.8});
  crowd.metrics.pushedId = -1;
  liveContact(s,tick);
  assert.equal(c.attendingId,-1);
  assert.equal(c.marcherRisk,0);
  assert.ok(!p.paired && !a.paired);
});
