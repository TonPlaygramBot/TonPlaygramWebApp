import test from 'node:test';
import assert from 'node:assert/strict';
import { lifeAction } from '../webapp/src/games/tiranastreets-november/shared/cityLife.mjs';
import { ammunitionQuote, reserveCapacity } from '../webapp/src/games/tiranastreets-november/shared/ammunition.mjs';
import { WEAPONS } from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';

const item = WEAPONS.find(w => w.category === 'rifle' && w.magazine > 0);
const fixture = ({
  x = 0, owned = true, cash = 0, reserve = 0, platformTpg = 0
} = {}) => {
  const p = { id: 'local', x, z: 0, health: 100, wanted: 0, cash, platformTpg,
    weapon: item.id, inventory: owned ? {[item.id]: {ammo: 0, reserve}} : {} };
  return { p, state: { elapsed: 1, players: {local: p}, shop: {x: 0, z: 0}, effects: [], effectSeq: 0 } };
};

test('active November arsenal restocks with street cash even when platform TPG is zero', () => {
  const { rounds, price } = ammunitionQuote(item, {reserve: 0}, 'mag');
  const { state, p } = fixture({cash: price});
  lifeAction(state, p, `buy:ammo:mag:${item.id}`);
  assert.equal(p.inventory[item.id].reserve, rounds);
  assert.equal(p.cash, 0);
  assert.equal(p.platformTpg, 0);
  assert.equal(state.effects.length, 1);
  lifeAction(state, p, `buy:ammo:mag:${item.id}`);
  assert.equal(p.inventory[item.id].reserve, rounds);
  assert.equal(state.effects.length, 1);
});

test('platform balance is never charged or used to unlock the arcade ammo', () => {
  const poor = fixture({platformTpg: 900});
  lifeAction(poor.state, poor.p, `buy:ammo:mag:${item.id}`);
  assert.equal(poor.p.inventory[item.id].reserve, 0);
  assert.equal(poor.p.platformTpg, 900);
  const notOwned = fixture({owned: false, cash: 900});
  lifeAction(notOwned.state, notOwned.p, `buy:ammo:mag:${item.id}`);
  assert.equal(notOwned.p.inventory[item.id], undefined);
  assert.equal(notOwned.p.cash, 900);
  const far = fixture({x: 20, cash: 900});
  lifeAction(far.state, far.p, `buy:ammo:mag:${item.id}`);
  assert.equal(far.p.inventory[item.id].reserve, 0);
  assert.equal(far.p.cash, 900);
  const full = fixture({reserve: reserveCapacity(item), cash: 900});
  lifeAction(full.state, full.p, `buy:ammo:mag:${item.id}`);
  assert.equal(full.p.cash, 900);
  assert.equal(full.state.effects.length, 0);
});
