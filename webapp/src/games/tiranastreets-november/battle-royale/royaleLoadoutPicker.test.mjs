import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyRoyaleStarter, canPickRoyaleItem, ROYALE_DEFAULT_LOADOUT,
  ROYALE_LOADOUT_CHOICES, RoyaleGrenades, validRoyaleLoadout
} from './royaleStarter.mjs';

test('default kit is available and the catalogue has unique selectable labels', () => {
  assert.equal(validRoyaleLoadout(ROYALE_DEFAULT_LOADOUT),true);
  assert.equal(new Set(ROYALE_LOADOUT_CHOICES.map(c=>c.id)).size,ROYALE_LOADOUT_CHOICES.length);
  assert.ok(ROYALE_LOADOUT_CHOICES.every(c=>c.label));
  assert.equal(new RoyaleGrenades().remaining,3);
});

test('invalid, duplicate, aliased and sparse kits cannot change match inventory', () => {
  const player={inventory:{existing:{ammo:2}},carriedSlots:['existing']};
  const [a,b,c]=ROYALE_DEFAULT_LOADOUT;
  const original=structuredClone(player);
  for(const ids of [null,[],[a,b],[a,b,c,a],[a,a,b],[a,b,'missing'],[a,b,'assaultRifleAttack'],new Array(3)]){
    assert.equal(applyRoyaleStarter(player,ids),false);
    assert.deepEqual(player,original);
  }
  assert.equal(canPickRoyaleItem(ROYALE_DEFAULT_LOADOUT,0,b),false);
  assert.equal(canPickRoyaleItem(ROYALE_DEFAULT_LOADOUT,3,c),false);
});

test('selection replaces only the local match starter and keeps slot order', () => {
  const [a,b,c]=ROYALE_DEFAULT_LOADOUT;
  const choice=ROYALE_LOADOUT_CHOICES.find(item=>![a,b,c].includes(item.id)).id;
  assert.equal(canPickRoyaleItem(ROYALE_DEFAULT_LOADOUT,0,choice),true);
  const chosen=[choice,b,c],local={},opponent={};
  assert.equal(applyRoyaleStarter(local,chosen),true);
  assert.equal(applyRoyaleStarter(opponent),true);
  assert.deepEqual(local.carriedSlots,chosen);
  assert.deepEqual(Object.keys(local.inventory),chosen);
  assert.equal(local.weapon,choice);
  assert.notEqual(local.carriedSlots,chosen);
  assert.deepEqual(opponent.carriedSlots,[a,b,c]);
  assert.notEqual(local.inventory,opponent.inventory);
});
