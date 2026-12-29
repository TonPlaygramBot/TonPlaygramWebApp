import { districts } from '../../revolucion/districtLocations.mjs';
import { PEACEFUL_CAST, guestVisit, peacefulCastSeed, type VenueGuest } from './venueGuestPolicy.mjs';
import { venueMediaRoles } from './VenueMediaGroup';

export type MarchGuest = {id:string; asset:VenueGuest} | {id:string; media:number};
type Site = {district:number; phase:string};
export type MarchGroup = readonly MarchGuest[];
export type GuestRoster = Map<number,MarchGroup[]>;

// A person owns one slot in the whole city, even if their street is asleep.
// Use the validated pair variants, never the original plus its smaller copy.
// Turi Media is a city companion. The player and personal avatar are not here.
const groups:MarchGroup[] = PEACEFUL_CAST.map(({id}) =>
  guestVisit(peacefulCastSeed(id,0)).map(asset=>({id:asset.id,asset}))
).sort((a,b)=>b.length-a.length);
export const marchCompanions=[
  ...venueMediaRoles,
  {id:'media-ali',name:'Ali',height:1.90,citizen:2}
] as const;
for (const [media,role] of marchCompanions.entries()) groups.push([{id:role.id,media}]);

function distribute(open:number[],parties:MarchGroup[],roster:GuestRoster) {
  const size=(d:number)=>roster.get(d)!.reduce((sum,g)=>sum+g.length,0);
  for(const party of parties){
    const next=open.reduce((best,d)=>size(d)<size(best)?d:best);
    roster.get(next)!.push(party);
  }
}
const all=districts.map((_,i)=>i);
const home:GuestRoster=new Map(all.map(d=>[d,[]]));
distribute(all,groups,home);

export function careerGuestRoster(events:readonly Site[]):GuestRoster {
  // Keep the other streets' assignments stable across handoffs or a new round.
  // Only a closed street's guests need a new destination.
  const open=all.filter(d=>events.some(e=>e.district===d && e.phase==='riot'));
  const roster:GuestRoster=new Map(open.map(d=>[d,[...home.get(d)!]]));
  if(open.length)distribute(open,all.filter(d=>!roster.has(d)).flatMap(d=>home.get(d)!),roster);
  return roster;
}
