import { FORCE_VEHICLE_BOUNDS } from '../shared/albanianForces.mjs';

// A single scenery prop. Rendering and the local arcade sweep use the
// same pose and the bounds of the original GLB at its native scale.
const id = 'fnsh_armored_van';
const bounds = FORCE_VEHICLE_BOUNDS.find(unit => unit.id === id);
export const vanBay = Object.freeze({
  id, x: -11.65, z: -9.5, yaw: Math.PI + .29,
  halfWidth: Number(bounds.w)/2, halfDepth: Number(bounds.d)/2, height: Number(bounds.h)
});
export const supportRange = 34;
export const vanLightSeconds = 9;

export function createVan() {
  return { cracked: false, litAt: -1 };
}
/** @typedef {ReturnType<typeof createVan>} VanState */

export function vanLit(van, elapsed) {
  return van.litAt >= 0 && elapsed >= van.litAt && elapsed - van.litAt < vanLightSeconds;
}

// One clock for both the parked view and the same vehicle during travel.
// Effects do not spawn playable rings or touch the district score.
export function markVan(van, elapsed, action, contact) {
  if (!van || action.author !== -1 || action.group || !contact.van) return false;
  if (action.kind === 'chalk' || action.kind === 'ink') {
    if (!van.cracked) contact.material = 'glass';
    van.cracked = true;
    return true;
  }
  if (action.kind !== 'flare') return false;
  if (!vanLit(van,elapsed)) van.litAt = elapsed;
  return true;
}

export function vanLabel(van, elapsed) {
  if (vanLit(van,elapsed)) return 'Furgon · Flakë';
  return van.cracked ? 'Furgon · Xhama të thyer' : 'Furgon · FNSH';
}
