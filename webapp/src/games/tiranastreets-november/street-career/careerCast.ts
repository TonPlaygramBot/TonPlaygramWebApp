import {CAREER_TURI} from '../../../config/playerCharacter.js';
import {VENUE_GUESTS} from './city/venueGuestCatalog.mjs';
import {marchCompanions} from './city/marchRoles.mjs';
import {CIVIC_NAMES,PEACEFUL_CAST,guestVisit,peacefulCastSeed} from './city/venueGuestPolicy.mjs';

export type CareerCharacter = Readonly<{
  id:string; label:string; url:string; size:number; sha256:string;
  height:number; media?:number; citizen?:number;
}>;

// Pin the same citizen bodies as the march wardrobe. Only the selected rig
// goes through the byte cache, digest check and private player decoder.
const companions = [
  {size:744420,sha256:'08a52a9a92bcd85b5dbcd175946e1d8bca9ea68961b9b379842a82daea3597f6'},
  {size:754628,sha256:'f2805ad70344f0625ac5dbb5f67a24fa514c7d7fb027fd4168b295363e7ceed9'},
  {size:744472,sha256:'897671e96a3afde319cacd2d46a161171e96bd391c1171974440b9a79fe69cc1'},
  {size:754628,sha256:'b2c903acc572d30d36f30135b195d51c5f55bb3ce57c1b33e76ca7f41d8988ee'},
] as const;

// Pairs share a visit, not a player slot. Resolve their individual catalog
// models here so the player uses the full rig when a reduced crowd copy exists.
const guests=PEACEFUL_CAST.flatMap(({id})=>guestVisit(peacefulCastSeed(id,0)).map(member=>{
  const asset=VENUE_GUESTS.find(entry=>entry.id===member.id)!;
  return {id:asset.id,label:CIVIC_NAMES[asset.id],url:asset.url,size:asset.bytes,sha256:asset.sha256,height:asset.height??1.76};
}));

export const careerCharacters:readonly CareerCharacter[] = [
  {...CAREER_TURI,label:'Turi',height:1.78},
  ...guests,
  ...marchCompanions.map(({id,name,height,citizen},media)=>({
    // The two Turi portraits need distinct, surname-free picker labels.
    ...companions[citizen],id,label:id==='media-turi'?'Turi 📹':name,height,media,citizen,
    url:`/assets/tirana-streets/population/citizen-${citizen}.glb`
  }))
];

export function careerCharacter(id?:string|null) {
  return careerCharacters.find(character=>character.id===id);
}
