import {WEAPON_STORE_CATALOG} from '../weaponStoreCatalog.mjs';

// Presentation only; leave saved inventory and the underlying catalog untouched.
const hiddenIds = new Set(WEAPON_STORE_CATALOG.filter(item=>item.category==='drone')
  .map(item=>item.weaponId));

export function isHiddenDroneOffering(id: string): boolean {
  return hiddenIds.has(id);
}
