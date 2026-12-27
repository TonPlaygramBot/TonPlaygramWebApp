import { ignition,burnSeconds } from './vehicleFire.mjs';
import { FORCE_VEHICLE_BOUNDS } from '../shared/albanianForces.mjs';

// Both Sprinters and the local arcade sweep use the same poses
// and the bounds of the original GLB at its native scale.
const id = 'police_van';
const bounds = FORCE_VEHICLE_BOUNDS.find(unit => unit.id === id);
export const vanBay = Object.freeze({
  id, x: -11.65, z: -21.75, yaw: Math.PI,
  halfWidth: Number(bounds.w)/2, halfDepth: Number(bounds.d)/2, height: Number(bounds.h)
});
// Doors open inwards. Both vehicles sit beyond the initial rank and
// beyond the tanker rollback; the Durrësit service strip is on the right.
// Keep the mapped trees and the angled Kalaja frontage clear at Toptani.
const right = (x,z)=>Object.freeze({...vanBay,x,z,yaw:0});
const medicalBays=[
  vanBay,vanBay,vanBay,right(10.65,-33.2),right(11.6,-67.2),vanBay,right(10.45,-54.1)
];
const transfer=right(11.65,-35.4);
const custodyBays=[
  transfer,transfer,right(11.65,-27),right(11.52,-25.5),
  Object.freeze({...vanBay,x:-11.2,z:-62.55}),right(11.65,-28.3),right(10.45,-46.1)
];
export function vanBayFor(index=0) {
  return medicalBays[index] ?? vanBay;
}
export function custodyBayFor(index=0) {
  return custodyBays[index] ?? transfer;
}
/** @param {VanUnit|undefined} van */
export function vanPose(van,index=van?.district) {
  return van?.transit ?? vanBayFor(index);
}
export const supportRange = 34;
export const vanLightSeconds = burnSeconds;

// Side of the Sprinter after centring the imported mesh. Its mirrors extend
// further than the sliding door, so the collision box is not the threshold.
export const vanDoorway = Object.freeze({
  x:-.98, z:-.36, width:1.38, floor:.41, header:2.26, stepX:-1.25, stepY:.205
});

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

/** @typedef {{cracked:boolean,litAt:number,fire?:ReturnType<typeof ignition>|null,charred?:boolean,district?:number,glassHits?:GlassContact[],transit?:ReturnType<typeof vanBayFor>,doorOpen?:number,doorOwner?:number}} VanUnit */
/** @typedef {VanUnit & {custody?:VanUnit}} VanState */
/** @returns {VanUnit} */
function vanState(district) {
  return { cracked: false, litAt: -1, ...(district ? {district} : {}) };
}

export function createVan(district=0) {
  return {...vanState(district),custody:vanState(district)};
}

export function vanLit(van, elapsed) {
  return van.litAt >= 0 && elapsed >= van.litAt && elapsed - van.litAt < vanLightSeconds;
}

// One clock for both the parked view and the same vehicle during travel.
// Effects do not spawn playable rings or touch the district score.
export function markVan(van, elapsed, action, contact, career=false) {
  if (!van || action.author !== -1 || action.group || !contact.van) return false;
  if (contact.custody) van=van.custody;
  if (!van) return false;
  if (action.kind === 'chalk' || action.kind === 'ink') {
    const bay=contact.custody ? custodyBayFor(van.district) : vanPose(van);
    const point=localGlassContact(bay,elapsed,contact);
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
  if (!van.charred && !van.fire && !vanLit(van,elapsed)) {
    van.litAt=elapsed;
    if (career) van.fire=ignition(contact.custody ? custodyBayFor(van.district) : vanPose(van),contact);
  }
  return true;
}

export function vanLabel(van, elapsed) {
  if (van.charred) return 'Furgon · I shkrumbuar';
  if (vanLit(van,elapsed)) return 'Furgon · Flakë';
  return van.cracked ? 'Furgon · Xhama të thyer' : 'Furgon · FNSH';
}
