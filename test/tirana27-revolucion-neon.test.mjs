import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { canPlayNeon, neonActive } from '../webapp/src/games/tiranastreets-november/revolucion/neon.mjs';

const idle = { x: 0, y: 0, sprint: false, action: false };
const laser = { ...idle, neon: 'laser' };

function start() {
  const s = begin(0);
  s.nextEffect = Infinity;
  s.resolve = 60;
  return s;
}

function play(s, input, frames) {
  step(s, input, .05);
  for (let i = 1; i < frames; i++) step(s, idle, .05);
}

const select = (s, kind) => commandArcade(s, { type: 'select', kind });
function paint(s) {
  select(s, 'ink');
  commandArcade(s, { type: 'aim', x: 0, y: -.62 });
  commandArcade(s, { type: 'down' });
  commandArcade(s, { type: 'up' });
}
function stow(s) {
  select(s, null);
  step(s, idle, .05);
  assert.equal(s.duel.player.selected, null);
}

test('one Ink release makes one paint mark without a bonus at different frame rates', () => {
  for (const frame of [1 / 60, .13]) {
    const s = start();
    const stock = s.duel.player.ammo.ink;
    paint(s);
    for (let i = 0; i * frame < 2.2; i++) step(s, idle, frame);
    assert.deepEqual(s.events, ['paint']);
    assert.equal(s.duel.effects.length, 1);
    const [hit] = s.duel.effects;
    assert.equal(hit.kind, 'ink');
    assert.equal(hit.material, 'asphalt');
    assert.equal(hit.target, null);
    assert.equal(s.duel.player.ammo.ink, stock - 1);
    assert.equal(s.resolve, 60);
    assert.equal(s.boost, 0);
    assert.equal(s.neon.usedAt, -1);
  }
});

test('the paint mark stays in street coordinates through camera changes and expires', () => {
  const s = start();
  paint(s);
  play(s, idle, 10);
  const [hit] = s.duel.effects;
  const {x,y,z} = hit;
  assert.ok(z < s.player.z && y > 0 && y < .1);
  commandArcade(s, {type:'aim', x:1.3, y:.5});
  play(s, idle, 11);
  assert.equal(s.duel.yaw, 1.3);
  assert.deepEqual([hit.x,hit.y,hit.z], [x,y,z]);
  play(s, idle, 70);
  assert.equal(s.duel.effects.length, 0);
  assert.equal(start().duel.effects.length, 0);
});

test('the bounded contact pool replaces the poster and one light show cannot pay twice', () => {
  const s = start();
  play(s, laser, 15);
  for (let i = 0; i < 12; i++) {
    paint(s);
    play(s, idle, 23);
    assert.ok(s.duel.effects.length > 0 && s.duel.effects.length <= 4);
  }
  assert.equal('marks' in s.neon, false);
  assert.equal(s.events.filter(cue => cue === 'neon').length, 1);
  assert.equal(s.events.filter(cue => cue === 'paint').length, 11);
  assert.equal(s.resolve, 70);
  assert.equal(s.duel.player.ammo.ink, 4);
});

test('the light show ignores early taps and expires after 4.2 seconds', () => {
  const s = start();
  play(s, laser, 12);
  assert.equal(canPlayNeon(s,'paintball'),false);
  select(s,'ink');
  step(s,idle,.04);
  assert.equal(s.duel.player.selected, null);
  play(s, laser, 71);
  assert.ok(s.neon.age > 4.1);
  step(s, idle, .05);
  assert.equal(neonActive(s.neon),false);
  assert.equal(s.neon.linkedAt,-1);
  assert.deepEqual(s.events, ['laser']);
});

test('a link at .65 seconds pays only on the paint splash, once per objective', () => {
  const s = start();
  play(s, laser, 13);
  assert.equal(s.neon.age, .65);
  assert.equal(canPlayNeon(s,'paintball'),true);
  paint(s);
  play(s, idle, 4);
  assert.equal(s.neon.linkedAt, 0);
  assert.deepEqual(s.events, ['laser']);
  assert.equal(s.resolve, 60);
  assert.equal(s.boost, 0);
  for (let i=0; i<10 && s.duel.effects.length === 0; i++) step(s, idle, .05);
  assert.equal(s.duel.effects.length, 1);
  assert.deepEqual(s.events.splice(0), ['laser','neon']);
  assert.equal(s.resolve, 70);
  assert.equal(s.boost, 5);
  assert.equal(s.neon.usedAt, 0);
  play(s, idle, 20);
  stow(s);
  const boost = s.boost;
  play(s, laser, 14);
  paint(s);
  play(s, idle, 39);
  assert.deepEqual(s.events, ['laser', 'paint']);
  assert.equal(s.resolve, 70);
  assert.ok(Math.abs(s.boost - (boost - 53 * .05)) < 1e-8);
});

test('a late link finishes the whole animation and caps resolve at 100', () => {
  const s = start();
  s.resolve = 98;
  play(s, laser, 82);
  paint(s);
  play(s, idle, 26);
  assert.equal(s.duel.player.action, null);
  assert.deepEqual(s.events, ['laser','neon']);
  assert.equal(s.resolve, 100);
  for (const fresh of [begin(0), begin(1)]) {
    assert.equal(fresh.neon.linkedAt, -1);
    assert.equal(fresh.neon.usedAt, -1);
    assert.equal(fresh.boost, 0);
  }
});

test('timing out before a splash cancels the unearned bonus', () => {
  const s = start();
  play(s, laser, 14);
  s.seconds = .24;
  paint(s);
  play(s, idle, 45);
  assert.equal(s.outcome, 'timeout');
  assert.deepEqual(s.events, ['laser', 'lose']);
  assert.equal(s.resolve, 60);
  assert.equal(s.boost, 0);
});

test('stowing or missing the street cancels the link and awards no sprint', () => {
  for (const cancel of [true,false]) {
    const s = start();
    play(s, laser, 14);
    select(s,'ink');
    step(s,idle,.05);
    assert.equal(s.neon.linkedAt,0);
    if (cancel) stow(s);
    else {
      commandArcade(s,{type:'aim',x:0,y:.7});
      commandArcade(s,{type:'down'});
      commandArcade(s,{type:'up'});
      play(s,idle,61);
      assert.equal(s.duel.last.material,'');
    }
    assert.equal(s.neon.linkedAt,-1);
    assert.equal(s.boost,0);
    assert.deepEqual(s.events,['laser']);
  }
});

test('the animation leaves walking, pickups and the street simulation unchanged', () => {
  const plain = begin(1), lit = begin(1);
  for (let i = 0; i < 150; i++) {
    const input = { ...idle, y: i < 40 ? 1 : 0 };
    step(plain, input, .05);
    step(lit, i === 0 ? { ...input, neon: 'laser' } : input, .05);
  }
  assert.ok(plain.events.includes('pickup') && plain.events.includes('hit'));
  for (const key of ['player', 'companion', 'pickups', 'gearPickups', 'cheer', 'prints', 'hazards',
    'index', 'progress', 'boost', 'resolve', 'seconds']) {
    assert.deepEqual(lit[key], plain[key], key);
  }
});

test('a rally ending after Ink selection preserves the new objective’s bonus', () => {
  const s = start();
  const { x, z } = s.chapter.stops[0];
  Object.assign(s.player, { x, z });
  for (let i = 0; i < 55; i++) {
    if (i === 14) select(s,'ink');
    step(s, { ...idle, action: true, neon: i === 0 ? 'laser' : undefined }, .05);
  }
  assert.equal(s.index, 1);
  assert.equal(s.neon.linkedAt, 0);
  paint(s);
  play(s,idle,23);
  assert.equal(s.neon.usedAt, 0);
  assert.equal(s.resolve, 60 + 12 + 10);
  stow(s);
  play(s, laser, 14);
  paint(s);
  play(s, idle, 39);
  assert.equal(s.neon.usedAt, 1);
  assert.equal(s.events.filter(cue => cue === 'neon').length, 2);
  assert.equal(s.resolve, 92);
});

test('neon, paintball, street art and cheers cannot overlap, including simultaneous taps', () => {
  for (const activity of [laser, { ink: true }]) {
    for (const other of [{ ...idle, art: 'egg' }, { ...idle, cheer: true }]) {
      for (const [first, next] of [[activity, other], [other, activity], [{ ...activity, ...other }, idle]]) {
        const s = start();
        Object.assign(s.player, { x: s.cheer.x, z: s.cheer.z });
        step(s, idle, .05);
        const tap = input => {
          if (input.ink) select(s,'ink');
          step(s, {...idle,...input}, .05);
        };
        tap(first);
        const active = () => [neonActive(s.neon), !!s.duel.player.selected, !!s.art, s.cheer.age >= 0];
        const initial = active();
        assert.equal(initial.filter(Boolean).length, 1);
        tap(next);
        assert.deepEqual(active(), initial);
      }
    }
  }
});
