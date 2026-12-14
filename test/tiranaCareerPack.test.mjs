import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveCareerPack } from '../webapp/src/games/tiranastreets-november/street-career/packDelivery.mjs';
import { CAREER_PRODUCTS } from '../webapp/src/games/tiranastreets-november/careerProducts.mjs';
import {
  WEAPONS,
  STARTER_WEAPON
} from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';
import { MISSIONS } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { createCampaign } from '../webapp/src/games/tiranastreets-november/street-career/campaignCore.mjs';

const campaign = createCampaign(MISSIONS, WEAPONS, STARTER_WEAPON);
const { weaponId, rounds } = [...CAREER_PRODUCTS.values()].find(
  (item) => item.rounds
);
const pack = { weaponId, rounds, receiptId: 'career-' + 'a'.repeat(64) };
const player = () => ({ inventory: { [weaponId]: { reserve: 0 } } });
test('one checkpoint stores both refill and receipt even if the server ack is lost', () => {
  const p = player(),
    profile = campaign.fresh();
  let writes = 0;
  const save = () => {
    writes++;
    return (
      profile.lastPack === pack.receiptId &&
      p.inventory[weaponId].reserve === rounds
    );
  };
  assert.equal(saveCareerPack(p, profile, pack, save), true);
  const restored = campaign.normalize(JSON.parse(JSON.stringify(profile)));
  assert.equal(restored.lastPack, pack.receiptId);
  assert.equal(saveCareerPack(p, restored, pack, save), true);
  assert.equal(p.inventory[weaponId].reserve, rounds);
  assert.equal(writes, 1);
});
test('failed storage, unavailable capacity or bad receipt keeps the pack pending', () => {
  const p = player(),
    profile = campaign.fresh();
  assert.equal(
    saveCareerPack(p, profile, pack, () => false),
    false
  );
  assert.equal(p.inventory[weaponId].reserve, 0);
  assert.equal(profile.lastPack, undefined);
  const never = () => assert.fail('invalid pack write');
  for (const bad of [
    { receiptId: 'other' },
    { rounds: rounds + 1 },
    { weaponId: 'invalid' }
  ]) {
    assert.equal(saveCareerPack(p, profile, { ...pack, ...bad }, never), false);
  }
  p.inventory[weaponId].reserve = 1e6;
  assert.equal(saveCareerPack(p, profile, pack, never), false);
  delete p.inventory[weaponId];
  assert.equal(saveCareerPack(p, profile, pack, never), false);
});
test('a paid refill survives an actual Career save, reload, and retry', () => {
  const playerState = player(),
    profile = campaign.fresh();
  const storage = new Map();
  const adapter = {
    getItem: (k) => storage.get(k),
    setItem: (k, v) => storage.set(k, v)
  };
  assert.equal(
    saveCareerPack(playerState, profile, pack, () => {
      return campaign.save(adapter, campaign.saveExplore(profile, playerState));
    }),
    true
  );
  const restored = campaign.load(adapter);
  assert.equal(restored.loadout.inventory[weaponId].reserve, rounds);
  assert.equal(restored.lastPack, pack.receiptId);
  assert.equal(
    saveCareerPack(restored.loadout, restored, pack, () =>
      assert.fail('duplicate')
    ),
    true
  );
});
test('a thrown checkpoint error rolls back the live player and receipt marker', () => {
  const p = player(),
    profile = campaign.fresh();
  assert.throws(
    () =>
      saveCareerPack(p, profile, pack, () => {
        throw Error('storage denied');
      }),
    /storage denied/
  );
  assert.equal(p.inventory[weaponId].reserve, 0);
  assert.equal(profile.lastPack, undefined);
});
