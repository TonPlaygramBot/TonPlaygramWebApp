import type {Player} from '../../shared/engine.mjs';
export type VenueGuest={id:string;url:string;bytes:number;sha256:string;triangles:number;joints:number;height?:number};
export const GUEST_ANCHORS:readonly Readonly<{x:number;z:number}>[];
export function guestAtVisit(seed:number):VenueGuest;
export function guestAllowed(input:{active:boolean;high:boolean;hidden:boolean;solo:boolean;paused:boolean;freeRoam:boolean;player:Player;nearDist:number;calm:boolean}):boolean;
export function guestAnchor(world:{surface:(x:number,z:number,below?:number)=>number;clearance:(p:{x:number;y:number;z:number},height:number,radius:number)=>boolean},ground:(x:number,z:number)=>number):{x:number;y:number;z:number}|null;
export const GUEST_PAIRS:readonly (readonly (VenueGuest & {textureMiB:number})[])[];
export function guestVisit(seed:number):readonly VenueGuest[];
type GuestAnchor={x:number;y:number;z:number};
export function guestAnchors(world:{surface:(x:number,z:number,below?:number)=>number;clearance:(p:GuestAnchor,height:number,radius:number)=>boolean},ground:(x:number,z:number)=>number,count:number,clear?:(p:GuestAnchor)=>boolean):GuestAnchor[]|null;

export const PEACEFUL_CAST:readonly Readonly<{id:string;label:string}>[];
export const ANDREA_WEST_COURT:Readonly<VenueGuest>;
export const WEST_COURT_CAST:readonly Readonly<{id:string;label:string}>[];
export function westCourtCastSeed(preference:unknown,randomSeed:number):number;
export function westCourtVisit(seed:number):readonly VenueGuest[];
export function peacefulCastPreference(value:unknown):string|null;
export function peacefulCastSeed(preference:unknown,randomSeed:number):number;
export function nextPeacefulCast(seed:number):{seed:number;next:number};
