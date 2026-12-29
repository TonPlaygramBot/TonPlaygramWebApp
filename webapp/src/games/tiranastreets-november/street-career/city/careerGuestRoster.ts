import type { VenueGuest } from './venueGuestPolicy.mjs';
import type * as T from 'three';
import { styleAli, styleReporter } from './MarchWardrobe';
import { fitCompanion } from './VenueMediaGroup';
import { marchCompanions } from './marchRoles.mjs';
export { marchCompanions };

export type MarchGuest = {id:string; asset:VenueGuest} | {id:string; media:number};
export { careerGuestRoster } from './marchRoster.mjs';
export type MarchGroup = readonly MarchGuest[];
export type GuestRoster = Map<number,MarchGroup[]>;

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
