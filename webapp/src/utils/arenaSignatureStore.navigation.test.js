import { beforeEach, expect, it, vi } from 'vitest';
import { getArenaSignatureInventory, getArenaSignatureSelection, setLegacyArenaFurniturePreference, prefersLegacyArenaFurniture, equipArenaSignatureSet, ARENA_SIGNATURE_SELECTION_EVENT } from './arenaSignatureStore.js';
import { ARENA_SIGNATURE_DEFAULT_ID } from '../config/arenaSignatureCommerce.js';

const { get, post, active } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), active: vi.fn() }));
vi.mock('./api.js', () => ({ get, post }));
vi.mock('./poolRoyalInventory.js', () => ({ poolRoyalAccountId: active }));
const fixture = {
  accountId: 'fixture-a',
  ownedSetIds: [ARENA_SIGNATURE_DEFAULT_ID, 'arena-signature-emerald'],
  selectedSetId: 'arena-signature-emerald',
  selectionMode: 'signature',
  balanceTPG: 75
};
beforeEach(() => { vi.resetAllMocks(); localStorage.clear(); active.mockReturnValue('fixture-a'); });
it('discard late authenticated inventory after an account switch', async () => {
  let finish;
  get.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const pending = getArenaSignatureInventory('fixture-a');
  active.mockReturnValue('fixture-b');
  finish(fixture);
  await expect(pending).rejects.toThrow('inventory_unavailable');
});
it('does not use an offline cached premium entitlement', async () => {
  get.mockResolvedValue({ error: 'Network request failed' });
  await expect(getArenaSignatureInventory('fixture-a')).rejects.toThrow('inventory_unavailable');
});
it('announces equip only after server confirms an owned set for the current account', async () => {
  const event = vi.fn();
  window.addEventListener(ARENA_SIGNATURE_SELECTION_EVENT, event);
  try {
    post.mockResolvedValue({ error: 'not_owned' });
    await expect(equipArenaSignatureSet('fixture-a', fixture.selectedSetId)).rejects.toThrow('not_owned');
    expect(event).not.toHaveBeenCalled();
    post.mockResolvedValue(fixture);
    await expect(equipArenaSignatureSet('fixture-a', fixture.selectedSetId)).resolves.toEqual(fixture);
    expect(event.mock.calls[0][0].detail).toEqual({accountId: fixture.accountId});
  } finally {
    window.removeEventListener(ARENA_SIGNATURE_SELECTION_EVENT, event);
  }
});

it('uses compact selection without asking for wallet fields in games', async () => {
  const { accountId, selectedSetId, ownedSetIds, selectionMode } = fixture;
  get.mockResolvedValue({ accountId, selectedSetId, ownedSetIds, selectionMode });
  await expect(getArenaSignatureSelection(accountId)).resolves.toEqual({ accountId, selectedSetId, ownedSetIds, selectionMode });
  expect(get).toHaveBeenCalledWith('/api/store/arena-signature/selection');
  await expect(getArenaSignatureInventory(accountId)).rejects.toThrow('inventory_unavailable');
});

it('can prefer existing styles per account without granting entitlement', async () => {
  expect(setLegacyArenaFurniturePreference('fixture-a', true)).toBe(true);
  expect(prefersLegacyArenaFurniture('fixture-a')).toBe(true);
  expect(setLegacyArenaFurniturePreference('fixture-b', true)).toBe(false);
  expect(prefersLegacyArenaFurniture('fixture-b')).toBe(false);
  post.mockResolvedValue(fixture);
  await equipArenaSignatureSet('fixture-a', fixture.selectedSetId);
  expect(prefersLegacyArenaFurniture('fixture-a')).toBe(false);
});
