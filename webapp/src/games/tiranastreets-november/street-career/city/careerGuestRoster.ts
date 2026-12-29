import { districts } from '../../revolucion/districtLocations.mjs';
import { PEACEFUL_CAST, guestVisit, peacefulCastSeed, type VenueGuest } from './venueGuestPolicy.mjs';
import type * as T from 'three';
import { styleAli, styleReporter } from './MarchWardrobe';
import { fitCompanion } from './VenueMediaGroup';
import { marchCompanions } from './marchRoles';
export { marchCompanions };

export type MarchGuest = {id:string; asset:VenueGuest} | {id:string; media:number};
type Site = {district:number; phase:string};
export type MarchGroup = readonly MarchGuest[];
export type GuestRoster = Map<number,MarchGroup[]>;

// A person owns one slot in the whole city, even if their street is asleep.
// Use the validated pair variants, never the original plus its smaller copy.
// Turi Media has a separate identity from the original player and avatar.
const groups:MarchGroup[] = PEACEFUL_CAST.map(({id}) =>
  guestVisit(peacefulCastSeed(id,0)).map(asset=>({id:asset.id,asset}))
).sort((a,b)=>b.length-a.length);
for (const [media,role] of marchCompanions.entries()) groups.push([{id:role.id,media}]);

function distribute(open:number[],parties:MarchGroup[],roster:GuestRoster) {
  const size=(d:number)=>roster.get(d)!.reduce((sum,g)=>sum+g.length,0);
  for(const party of parties){
    const next=open.reduce((best,d)=>size(d)<size(best)?d:best);
    roster.get(next)!.push(party);
  }
}
const all=districts.map((_,i)=>i);

export function careerGuestRoster(events:readonly Site[],playerId?:string|null):GuestRoster {
  // A lobby pick claims just one identity, including either member of a
  // pair. Keep their partner's reduced rig, and leave the city catalog intact.
  const home:GuestRoster=new Map(all.map(d=>[d,[]]));
  const parties=groups.map(group=>group.filter(g=>g.id!==playerId)).filter(group=>group.length);
  distribute(all,parties,home);
  // Keep the other streets' assignments stable across handoffs or a new round.
  // Only a closed street's guests need a new destination.
  const open=all.filter(d=>events.some(e=>e.district===d && e.phase==='riot'));
  const roster:GuestRoster=new Map(open.map(d=>[d,[...home.get(d)!]]));
  if(open.length)distribute(open,all.filter(d=>!roster.has(d)).flatMap(d=>home.get(d)!),roster);
  return roster;
}

/** Use the same private wardrobe and proportions when the player takes a role. */
export function fitMarchCompanion(source:T.Object3D,media:number,handheld=true){
  const role=marchCompanions[media];
  const companion=fitCompanion(source,role.id==='media-ali'?0:media,handheld);
  const {root,owned,props}=companion;
  try{
    root.name=role.name;
    if(role.id==='media-ali')styleAli(root,owned,props);
    if(role.id==='media-turi')styleReporter(root,owned,props);
    return companion;
  }catch(error){
    companion.dispose();
    throw error;
  }
}
