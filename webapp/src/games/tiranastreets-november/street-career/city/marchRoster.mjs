// Keep the district simulation independent of Three.js and rig material loaders.
import { districts } from '../../revolucion/districtLocations.mjs';
import { PEACEFUL_CAST, guestVisit, peacefulCastSeed } from './venueGuestPolicy.mjs';
import { marchCompanions } from './marchRoles.mjs';

/** @typedef {import('./careerGuestRoster').GuestRoster} GuestRoster */
/** @typedef {import('./careerGuestRoster').MarchGroup} MarchGroup */

// A person owns one slot in the whole city, even if their street is asleep.
// Use the validated pair variants, never the original plus its smaller copy.
// Turi Media has a separate identity from the original player and avatar.
/** @type {MarchGroup[]} */
const groups = PEACEFUL_CAST.map(({id}) =>
  guestVisit(peacefulCastSeed(id,0)).map(asset=>({id:asset.id,asset}))
).sort((a,b)=>b.length-a.length);
for (const [media,role] of marchCompanions.entries()) groups.push([{id:role.id,media}]);

/** @param {number[]} open @param {MarchGroup[]} parties @param {GuestRoster} roster */
function distribute(open,parties,roster) {
  const size=(d)=>roster.get(d).reduce((sum,g)=>sum+g.length,0);
  for(const party of parties){
    const next=open.reduce((best,d)=>size(d)<size(best)?d:best);
    roster.get(next).push(party);
  }
}
const all=districts.map((_,i)=>i);

/**
 * @param {readonly {district:number, phase:string}[]} events
 * @param {string|null} [playerId]
 * @returns {GuestRoster}
 */
export function careerGuestRoster(events,playerId) {
  // A lobby pick claims just one identity, including either member of a
  // pair. Keep their partner's reduced rig, and leave the city catalog intact.
  /** @type {GuestRoster} */
  const home=new Map(all.map(d=>[d,[]]));
  const parties=groups.map(group=>group.filter(g=>g.id!==playerId)).filter(group=>group.length);
  distribute(all,parties,home);
  // Keep the other streets' assignments stable across handoffs or a new round.
  // Only a closed street's guests need a new destination.
  const open=all.filter(d=>events.some(e=>e.district===d && e.phase==='riot'));
  /** @type {GuestRoster} */
  const roster=new Map(open.map(d=>[d,[...home.get(d)]]));
  if(open.length)distribute(open,all.filter(d=>!roster.has(d)).flatMap(d=>home.get(d)),roster);
  return roster;
}
