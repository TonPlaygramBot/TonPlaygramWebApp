import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveOwnedArenaSignatureSet } from './arenaSignatureSession.mjs';

const free = Object.freeze({id: 'arena-signature-midnight'});
const premium = Object.freeze({id: 'arena-signature-cognac'});
const other = Object.freeze({id: 'arena-signature-walnut'});
const findSet = id => [free, premium, other].find(set => set.id === id);
const inventory = {accountId:'A', selectedSetId:premium.id, ownedSetIds:[free.id,premium.id], selectionMode:'signature'};

test('a server-equipped set is rendered only for the rightful active account', () => {
  assert.equal(resolveOwnedArenaSignatureSet({accountId:'A', inventory, findSet}), premium);
  assert.equal(resolveOwnedArenaSignatureSet({accountId:'B', inventory, findSet}), null);
  assert.equal(resolveOwnedArenaSignatureSet({accountId:'guest', inventory, findSet}), free);
});
test('unknown, unowned and unavailable sets preserve existing owned styling', () => {
  for (const invalid of [null, {}, {...inventory, selectionMode:'legacy'}, {...inventory, selectedSetId:other.id}, {...inventory, selectedSetId:'unknown', ownedSetIds:['unknown']}]) {
    assert.equal(resolveOwnedArenaSignatureSet({accountId:'A', inventory:invalid, findSet}), null);
  }
});
test('the explicitly selected free Signature set can replace a legacy preference', () => {
  assert.equal(resolveOwnedArenaSignatureSet({accountId:'A', inventory:{...inventory, selectedSetId:free.id}, findSet}), free);
});
