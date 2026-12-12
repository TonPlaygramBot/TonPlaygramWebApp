import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { arrestTime, liveContact, warningTime } from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';

const idle = Object.freeze({x:0, y:0, action:false, sprint:false});
const session = (mode = 'free', extra = {}) => begin(0, false, {...preset(mode), ...extra});
const count = (s, cue) => s.events.filter(e => e === cue).length;
function run(s, frames) {
  for (let i = 0; i < frames; i++) step(s, idle, tick);
}
function standBy(s, officer) {
  Object.assign(s.player, { x:officer.x, z:officer.z + .8 });
}

for (const mode of ['free', 'sandbox']) {
  test(mode + ' needs a real push and one continuous encounter to arrest Turi', () => {
    const s = session(mode), {agents, metrics} = s.session.crowd;
    const a = agents.find(a => a.faction === 'police');
    standBy(s,a);
    step(s, {...idle, action:true}, tick);
    assert.equal(metrics.pushedId, a.id);
    assert.equal(s.contact.ownerId, a.id);
    assert.equal(s.contact.phase, 'warn');
    assert.equal(s.contact.risk, tick / arrestTime);
    assert.equal(walkOut(s), false);
    assert.equal(count(s,'clashCall'), 1);
    const warningFrame = Math.ceil(warningTime / tick);
    run(s, warningFrame - 2);
    assert.equal(metrics.pushedId, -1);
    assert.equal(s.contact.ownerId, a.id);
    assert.equal(s.contact.phase, 'warn');
    assert.equal(s.contact.distress, 0);
    assert.equal(count(s,'lineWarning'), 1);
    run(s,1);
    assert.equal(s.contact.phase, 'reach');
    assert.ok(a.duel.reach > 0 && a.duel.reach < 1);
    assert.equal(s.contact.distress, 1);
    assert.equal(count(s,'disoriented'), 1);
    run(s, Math.round(arrestTime / tick) - warningFrame - 1);
    assert.equal(s.contact.phase, 'hold');
    assert.equal(a.duel.reach, 1);
    assert.equal(s.outcome, '');
    run(s,1);
    assert.equal(s.outcome, 'arrested');
    assert.equal(s.contact.risk, 1);
    assert.equal(count(s,'lose'), 1);
    const clock = s.elapsed;
    run(s,60);
    assert.equal(clock, s.elapsed);
    assert.equal(count(s, 'lose'), 1);
    assert.equal(count(s, 'disoriented'), 1);
    const next = session(mode);
    assert.equal(next.contact.ownerId, -1);
    assert.equal(next.contact.risk, 0);
    assert.equal(next.session.crowd.agents[a.id].duel.reach, 0);
  });

  test(mode + ' proximity alone does not start contact or block travel', () => {
    const s = session(mode);
    standBy(s,s.session.crowd.agents[0]);
    run(s,1);
    assert.ok(s.session.crowd.metrics.touching);
    run(s, Math.ceil(arrestTime / tick));
    assert.equal(s.contact.risk, 0);
    assert.equal(s.contact.ownerId, -1);
    assert.equal(count(s,'lineWarning'), 0);
    assert.equal(s.outcome, '');
    assert.equal(walkOut(s), true);
    assert.equal(s.tour.walking, true);
    step(s, {...idle,action:true}, tick);
    assert.equal(s.contact.phase, 'idle');
  });
}

// Freeze the crowd positions while testing the contact clock independently
// of AI decisions, distance changes and the crowd's own pressure timer.
function ownedEncounter() {
  const s = session();
  const {agents, metrics} = s.session.crowd;
  const owner = agents.find(a => a.unit === 'shqiponjat');
  const other = agents.find(a => a.unit === 'operacionalja');
  standBy(s, owner);
  metrics.pushedId = owner.id;
  liveContact(s, warningTime + .25);
  assert.equal(s.contact.ownerId, owner.id);
  assert.ok(owner.duel.reach > 0);
  metrics.pushedId = -1;
  return {s, owner, other};
}

test('a different pushed officer cannot inherit an existing contact clock', () => {
  const {s, owner, other} = ownedEncounter();
  Object.assign(other, {x:s.player.x+.3, z:s.player.z});
  s.session.crowd.metrics.pushedId = other.id;
  const before = s.contact.risk;
  liveContact(s, tick);
  assert.equal(s.contact.ownerId, owner.id);
  assert.equal(s.contact.officer, owner.id);
  assert.ok(s.contact.risk > before);
  assert.equal(other.duel.reach, 0);
  owner.z -= 3;
  liveContact(s, tick);
  assert.equal(s.contact.ownerId, -1);
  assert.equal(owner.duel.reach, 0);
  assert.equal(s.contact.risk, 0);
  s.session.crowd.metrics.pushedId = -1;
  liveContact(s, tick);
  assert.equal(s.contact.phase, 'idle');
  s.session.crowd.metrics.pushedId = other.id;
  liveContact(s, tick);
  assert.equal(s.contact.ownerId, other.id);
  assert.equal(s.contact.phase, 'warn');
  assert.equal(s.contact.risk, tick / arrestTime);
  assert.equal(s.contact.distress, 0);
});

test('interrupted contact clears the animation and risk without a delayed arrest', () => {
  const interruptions = {
    spectator: (s) => { s.session.camera.kind = 'spectator'; },
    dash: (s) => { s.session.dash = .18; },
    fall: (s) => { s.duel.player.fall = .2; },
    stun: (_, a) => { a.duel.stun = .25; },
    stumble: (_, a) => { a.state = 'stumble'; },
    recovery: (_, a) => { a.state = 'recover'; },
    disperse: (_, a) => { a.dispersing = true; },
    action: (_, a) => { a.duel.action = {kind:'pad',phase:'wind'}; },
    obstruction: (s, a) => {
      const z = (a.z + s.player.z)/2;
      s.duel.walls.push({minX:a.x-1,maxX:a.x+1,minY:0,maxY:2,minZ:z,maxZ:z,material:'glass'});
    }
  };
  for (const [reason, change] of Object.entries(interruptions)) {
    const {s, owner} = ownedEncounter();
    change(s, owner);
    liveContact(s,tick);
    assert.equal(owner.duel.reach, 0, reason);
    assert.equal(s.contact.ownerId, -1, reason);
    assert.equal(s.contact.officer, -1, reason);
    assert.equal(s.contact.phase, 'idle', reason);
    assert.equal(s.contact.risk, 0, reason);
    assert.equal(s.contact.distress, 0, reason);
    liveContact(s,arrestTime);
    assert.equal(s.outcome, '', reason);
    assert.equal(count(s,'lose'),0,reason);
  }
});

test('a marcher, a practice partner or a police session cannot start a city encounter', () => {
  for (const s of [session(), session('sandbox',{practice:'guard'}), session('police'),
    session('sandbox',{police:true})]) {
    const a = s.session.crowd.agents.find(a => a.faction === (s.tour ? 'marcher' : 'police'));
    standBy(s,a);
    s.session.crowd.metrics.pushedId = a.id;
    liveContact(s,arrestTime);
    assert.equal(s.contact.risk, 0);
    assert.equal(s.contact.phase, 'idle');
    assert.equal(s.outcome, '');
  }
});

function tapChalk(s, yaw = 0) {
  commandArcade(s, {type:'select', kind:'chalk'});
  if (yaw) commandArcade(s,{type:'aim', x:yaw, y:0});
  commandArcade(s, {type:'down'});
  commandArcade(s, {type:'up'});
}

for (const material of ['side wall', 'end wall', 'metal', 'shield']) {
  test('Chalk rebounds once off ' + material + ' with a single contact, sound and inventory cost', () => {
    const s = material === 'shield' ? session('sandbox',{practice:'guard'}) : session();
    if (material === 'metal') Object.assign(s.trucks[0],{x:0,z:-6,yaw:0});
    const d = s.duel, stock = d.player.ammo.chalk;
    tapChalk(s, material === 'side wall' ? Math.PI/2 : material === 'end wall' ? Math.PI : 0);
    let incoming;
    for (let i=0; i<120 && !d.last; i++) {
      const shot = d.shots[0];
      if (shot) incoming = {vx:shot.vx, vz:shot.vz};
      run(s,1);
    }
    const bounce = d.shots[0], hit = d.last;
    assert.ok(incoming && bounce?.resting);
    assert.equal(hit.material, material.endsWith('wall') ? 'wall' : material);
    assert.equal(hit.id,bounce.action.id);
    assert.equal(hit.author,-1);
    assert.equal(hit.target,material === 'shield' ? d.partner : null);
    assert.equal(hit.result,material === 'shield' ? 'blocked' : material === 'metal' ? 'hit' : 'miss');
    assert.equal(bounce.action.resolved,true);
    assert.ok(bounce.vy > 0);
    assert.ok(incoming.vx*bounce.vx + incoming.vz*bounce.vz < 0);
    assert.ok(Math.hypot(bounce.vx,bounce.vz) < Math.hypot(incoming.vx,incoming.vz));
    assert.equal(d.effects.filter(e => e.id === hit.id).length,1);
    // Add another obstacle on the return arc. The resting prop disappears
    // on contact, without producing a second interaction or hit event.
    const x = bounce.x + .09*bounce.vx, z = bounce.z + .09*bounce.vz;
    d.walls.push({minX:x-.03,maxX:x+.03,minZ:z-.03,maxZ:z+.03,minY:0,maxY:3,material:'glass'});
    run(s,12);
    assert.equal(d.shots.length,0);
    assert.equal(d.last, hit);
    assert.equal(d.sounds.filter(e => e.author === -1).length,1);
    assert.equal(d.effects.filter(e => e.id === hit.id).length,1);
    assert.equal(d.player.ammo.chalk,stock-1);
    assert.equal(d.score,0);
    run(s,60);
    assert.equal(d.effects.some(e => e.id === hit.id),false);
  });
}

test('Chalk leaves no loose prop after a practice tag or panel, and the civic bonus stays separate', () => {
  for (const practice of ['contact','panel']) {
    const s = session('sandbox',{practice});
    tapChalk(s);
    run(s,30);
    assert.equal(s.duel.last.material, practice === 'contact' ? 'body' : 'glass');
    assert.equal(s.duel.shots.length,0);
    assert.equal(s.duel.score,Number(practice === 'contact'));
  }
  const bonus = begin(0,true);
  tapChalk(bonus);
  run(bonus,90);
  assert.equal(bonus.duel.player.selected,null);
  assert.equal(bonus.duel.engaged,false);
  assert.equal(bonus.duel.last,null);
  assert.equal(bonus.duel.shots.length,0);
});
