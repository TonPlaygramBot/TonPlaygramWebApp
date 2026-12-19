import { get, post } from './api.js';
import { poolRoyalAccountId } from './poolRoyalInventory.js';
import { ARENA_SIGNATURE_DEFAULT_ID, isArenaSignatureSetId } from '../config/arenaSignatureCommerce.js';

export const ARENA_SIGNATURE_SELECTION_EVENT = 'arenaSignatureSelectionChange';
const path = '/api/store/arena-signature';

function current(accountId) {
  return accountId && accountId !== 'guest' && poolRoyalAccountId() === accountId;
}


const preferenceKey = accountId => 'arenaSignatureLegacyAppearance:' + accountId;

/** Appearance only. Setting this never provides a paid entitlement. */
export function prefersLegacyArenaFurniture(accountId) {
  if (!current(accountId)) return false;
  try { return window.localStorage.getItem(preferenceKey(accountId)) === 'true'; }
  catch { return false; }
}

export function setLegacyArenaFurniturePreference(accountId, enabled) {
  if (!current(accountId)) return false;
  try {
    if (enabled) window.localStorage.setItem(preferenceKey(accountId), 'true');
    else window.localStorage.removeItem(preferenceKey(accountId));
  } catch { return false; }
  window.dispatchEvent(new CustomEvent(ARENA_SIGNATURE_SELECTION_EVENT, { detail: { accountId } }));
  return true;
}

function selection(result, accountId) {
  if (!current(accountId) || result?.accountId !== accountId ||
      !Array.isArray(result.ownedSetIds) || !result.ownedSetIds.includes(ARENA_SIGNATURE_DEFAULT_ID) ||
      !result.ownedSetIds.every(isArenaSignatureSetId) || !result.ownedSetIds.includes(result.selectedSetId) ||
      (result.selectionMode !== 'legacy' && result.selectionMode !== 'signature')) throw new Error('inventory_unavailable');
  return result;
}

function inventory(result, accountId) {
  const checked = selection(result, accountId);
  if (!Number.isFinite(checked.balanceTPG)) throw new Error('inventory_unavailable');
  return checked;
}

/** Match launch projection: no TPG balance or transaction fields. */
export async function getArenaSignatureSelection(accountId) {
  if (!current(accountId)) throw new Error('account_mismatch');
  return selection(await get(path + '/selection'), accountId);
}

export async function getArenaSignatureCatalog() {
  const response = await get(path + '/catalog');
  if (response?.enabled !== true || !Array.isArray(response.items)) return [];
  return response.items.filter(item => isArenaSignatureSetId(item?.id) &&
    typeof item.label === 'string' && Number.isSafeInteger(item.priceTPG) &&
    (item.id === ARENA_SIGNATURE_DEFAULT_ID ? item.priceTPG === 0 : item.priceTPG > 0));
}

export async function getArenaSignatureInventory(accountId) {
  if (!current(accountId)) throw new Error('account_mismatch');
  return inventory(await get(path + '/inventory'), accountId);
}

export async function placeArenaSignatureOrder(accountId, item, idempotencyKey) {
  if (!current(accountId)) throw new Error('account_mismatch');
  const response = await post(path + '/checkout', {
    accountId, itemId: item.id, expectedPrice: item.priceTPG, idempotencyKey
  });
  if (response?.error) throw new Error(response.error);
  if (!/^arena-signature-[0-9a-f]{64}$/.test(response?.receiptId || '')) throw new Error('payment_unconfirmed');
  return inventory(response, accountId);
}

export async function equipArenaSignatureSet(accountId, itemId) {
  if (!current(accountId)) throw new Error('account_mismatch');
  const response = await post(path + '/equip', { accountId, itemId });
  if (response?.error) throw new Error(response.error);
  const secured = inventory(response, accountId);
  if (secured.selectedSetId !== itemId || secured.selectionMode !== 'signature') throw new Error('equip_unconfirmed');
  if (!setLegacyArenaFurniturePreference(accountId, false)) {
    window.dispatchEvent(new CustomEvent(ARENA_SIGNATURE_SELECTION_EVENT, { detail: { accountId } }));
  }
  return secured;
}
