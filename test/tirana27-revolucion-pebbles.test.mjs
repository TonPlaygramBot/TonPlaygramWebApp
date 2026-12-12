import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { commandArcade, kits } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { createArcadeEffects } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeEffects.ts';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const advance = s => step(s,{x:0,y:0},tick);
function select(s,kind) {
  commandArcade(s,{type:'select',kind});
  commandArcade(s,{type:'aim',x:0,y:-.65});
  advance(s);
}

for (const kind of ['chalk','ink']) {
  test('Free Protest shortens only the idle tail of '+kind+' and requires a new tap', () => {
    const s = begin(0,false,preset('free')), player = s.duel.player;
    select(s,kind);
    const stock = player.ammo[kind];
    commandArcade(s,{type:'down'});
    commandArcade(s,{type:'up'});
    advance(s);
    const first = player.action;
    assert.equal(first.wind,kits[kind].wind);
    assert.ok(first.recovery > 0 && first.recovery < kits[kind].recovery);
    let ticks = 1;
    while (player.action && ticks < 120) {
      advance(s);
      ticks++;
    }
    assert.ok(ticks*tick < kits[kind].wind + kits[kind].active + kits[kind].follow + kits[kind].recovery);
    assert.equal(player.ammo[kind],stock-1);
    assert.equal(s.duel.sounds.filter(e => e.id===first.id).length,1);
    commandArcade(s,{type:'down'});
    advance(s);
    assert.notEqual(player.action.id,first.id);
    commandArcade(s,{type:'cancel'});
    advance(s);
    assert.equal(player.ammo[kind],stock-1);
    assert.equal(player.action,null);
  });
}

test('one small chip moves from the palm into the shared chalk batch and leaves dry dust on first contact', t => {
  const s = begin(0,false,preset('free')), d = s.duel;
  const fx = createArcadeEffects();
  t.after(() => fx.dispose());
  const pool = type => fx.group.children.find(mesh => mesh.geometry.type === type);
  const chips = pool('IcosahedronGeometry'), colour = pool('SphereGeometry');
  const size = () => Math.hypot(...chips.instanceMatrix.array.slice(0,3));
  const dust = fx.group.getObjectByName('Arcade · colour puffs');
  select(s,'chalk');
  fx.update(s,false);
  const large = size();
  select(s,'ink');
  commandArcade(s,{type:'down'});
  for (let i=0;i<28;i++) advance(s);
  fx.update(s,false);
  const small = size();
  assert.ok(small > 0 && small < large);
  assert.equal(chips.count,1);
  assert.equal(colour.count,0);
  const origin = chips.instanceMatrix.array.slice(12,15);
  commandArcade(s,{type:'up'});
  advance(s);
  fx.update(s,false);
  assert.equal(chips.count,1);
  assert.equal(colour.count,0);
  assert.deepEqual(chips.instanceMatrix.array.slice(12,15),origin);
  for (let i=0;i<24 && !d.last;i++) advance(s);
  assert.equal(d.last.pebble,true);
  assert.equal(d.last.paint,undefined);
  assert.equal(d.last.material,'asphalt');
  assert.equal(d.shots[0].resting,true);
  advance(s);
  fx.update(s,false);
  assert.ok(dust.count>0);
  assert.equal(colour.count,0);
  fx.update(s,true);
  assert.equal(dust.count,0);
  for (let i=0;i<60;i++) advance(s);
  assert.equal(d.sounds.filter(e => e.pebble).length,1);
  assert.equal(d.player.ammo.ink,15);
  assert.equal(d.player.ammo.chalk,12);
  assert.equal(d.effects.some(e => e.pebble),false);
  assert.equal(d.shots.length,0);
  assert.equal(s.events.includes('paint'),false);
});
