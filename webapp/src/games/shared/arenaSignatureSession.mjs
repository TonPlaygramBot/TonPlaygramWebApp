// Frozen per game launch. Server identity and possession are both required.
export const FREE_ARENA_SIGNATURE_SET_ID = 'arena-signature-midnight';

export function resolveOwnedArenaSignatureSet({ accountId, inventory, findSet }) {
  if (!accountId || accountId === 'guest') return findSet(FREE_ARENA_SIGNATURE_SET_ID);
  // Use the existing customization path offline and before the account explicitly
  // equips its first Signature bundle. Existing unlocked options remain usable.
  if (!inventory || String(inventory.accountId) !== String(accountId) || inventory.selectionMode !== 'signature') return null;
  if (!Array.isArray(inventory.ownedSetIds) || !inventory.ownedSetIds.includes(inventory.selectedSetId)) return null;
  return findSet(inventory.selectedSetId) ?? null;
}
