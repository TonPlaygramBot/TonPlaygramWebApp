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

// Only store the last three local contacts. No render dependencies or
// world-space references survive a change of district or vehicle pose.
/** @typedef {{x:number,y:number,z:number,flank:boolean,at:number}} GlassContact */
export const crackLimit = 3;
export function localGlassContact(bay, elapsed, hit) {
  const c=Math.cos(bay.yaw), sn=Math.sin(bay.yaw);
  const dx=hit.x-bay.x,dz=hit.z-bay.z;
  const x=dx*c-dz*sn, z=dx*sn+dz*c;
  if (![x,hit.y,z,elapsed].every(Number.isFinite)) return;
  return {x, y:hit.y, z, flank: Math.abs(hit.nx*c-hit.nz*sn)>.5, at:elapsed};
}

export function recordGlass(state, point) {
  const list=state.glassHits ??= [];
  if (list.length>=crackLimit) list.shift();
  list.push(point);
}

/** @returns {{cracked:boolean,litAt:number,glassHits?:GlassContact[]}} */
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
    const point=localGlassContact(vanBay,elapsed,contact);
    if (!point) return false;
    // Glazing spans only the cabin belt. Leave contacts with solid bodywork
    // on the existing metal effect, including the gaps between windows.
    const {x,y,z,flank}=point;
    if (y<1.19 || y>2.02 || (flank ?
        z < -2.12 || z > 3.14 || (z > -1.24 && z < -1.01) :
        Math.abs(x) > (z<0 ? .9 : .82))) return false;
    recordGlass(van,point);
    contact.material = 'glass';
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
