import {WEST_COURT} from './venueSites.mjs';
import {VENUE_GUESTS} from './venueGuestCatalog.mjs';
/** Existing outdoor recreation plaza, not a simulated or targetable NPC. */
export const GUEST_ANCHORS=Object.freeze([
  {x:WEST_COURT.x+0.8,z:WEST_COURT.z-WEST_COURT.w/2-2.0},
  {x:WEST_COURT.x-1.4,z:WEST_COURT.z-WEST_COURT.w/2-2.0}
].map(Object.freeze));
export function guestAtVisit(seed) {
 return VENUE_GUESTS[((seed>>>0)%VENUE_GUESTS.length)];
}
export function guestAllowed({active,high,hidden,solo,paused,freeRoam,player,nearDist,calm}) {
 return active===true&&high===true&&hidden===false&&solo===true&&paused===false&&freeRoam===true&&calm===true&&
  player?.health>0&&!player.carId&&!player.aircraftId&&!player.arrest&&!player.wanted&&
  (!player.weapon||player.weapon==='punch')&&!player.input?.fire&&Number.isFinite(nearDist)&&nearDist<24;
}
export function guestAnchor(world,ground) {
 for(const p of GUEST_ANCHORS){
  const base=ground(p.x,p.z),y=world.surface(p.x,p.z,base+.35);
  if(Number.isFinite(base)&&Math.abs(y-base)<=.35&&Number.isFinite(y)&&world.clearance({...p,y:y+.02},1.9,.45))return {...p,y};
 }
 return null;
}
