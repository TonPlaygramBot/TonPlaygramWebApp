/**
 * Synthetic storefront only. This module is not imported by production gameplay
 * or the save system. No browser storage is read or written.
 */
export const SANDBOX_PERMANENT_ENTITLEMENTS = Object.freeze({
  'tirana-armorCarrier': 'armorCarrier',
  'tirana-scope4x': 'scope4x',
  'tirana-sigsauerTacticalAttack': 'sigsauerTacticalAttack'
});

const sameSession = (a, b) => typeof a?.accountScope === 'string' && !!a.accountScope &&
  a.accountScope === b?.accountScope && Number.isSafeInteger(a.epoch) && a.epoch === b?.epoch;

// Only this module can create a snapshot accepted for projection.
const snapshots = new WeakSet();

/** The transport must go through the existing signed, sandbox-only Store route. */
export async function loadSandboxPermanentEntitlements({get, getSession}) {
  const current = getSession();
  const before = {accountScope:current?.accountScope, epoch: current?.epoch};
  if (!sameSession(before, before)) return null;
  let quote;
  try { quote = await get('/api/store/tirana-streets'); } catch { return null; }
  if (!sameSession(before, getSession()) || quote?.error || quote?.accountScope !== before.accountScope ||
      !Array.isArray(quote.owned) || !Array.isArray(quote.items)) return null;
  const catalogue = new Set(quote.items.filter(item =>
    Object.hasOwn(SANDBOX_PERMANENT_ENTITLEMENTS, item?.sku) &&
    item.entitlementId === SANDBOX_PERMANENT_ENTITLEMENTS[item.sku]).map(item => item.sku));
  const ids = [...new Set(quote.owned.filter(sku => catalogue.has(sku))
    .map(sku => SANDBOX_PERMANENT_ENTITLEMENTS[sku]))];
  const snapshot = Object.freeze({...before, ids: Object.freeze(ids)});
  snapshots.add(snapshot);
  return snapshot;
}

/**
 * Overlay over the current canonical local loadout after newRun/campaign.apply.
 * Do not replace player.inventory with this view or pass it to campaign.save or
 * campaign.resolve. Only canonical local state is saved. Platform-only copies
 * do not seed rounds, select an item, deduct funds, or replace earned copies.
 */
export function projectSandboxPermanentEntitlements(localInventory, snapshot, session) {
  const inventory = Object.create(null);
  for (const [id, value] of Object.entries(localInventory ?? {}))
    inventory[id] = Object.freeze({...value});
  const accountOnly = [];
  if (snapshots.has(snapshot) && sameSession(snapshot, session)) {
    for (const id of snapshot.ids) {
      if (Object.hasOwn(inventory, id)) continue;
      inventory[id] = Object.freeze({ammo:0, reserve:0});
      accountOnly.push(id);
    }
  }
  return Object.freeze({inventory:Object.freeze(inventory), accountOnly:Object.freeze(accountOnly)});
}
