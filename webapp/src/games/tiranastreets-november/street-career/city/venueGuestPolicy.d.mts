import type {Player} from '../../shared/engine.mjs';
export type VenueGuest={id:string;url:string;bytes:number;sha256:string;triangles:number;joints:number;height?:number};
export const GUEST_ANCHORS:readonly Readonly<{x:number;z:number}>[];
export function guestAtVisit(seed:number):VenueGuest;
export function guestAllowed(input:{active:boolean;high:boolean;hidden:boolean;solo:boolean;paused:boolean;freeRoam:boolean;player:Player;nearDist:number;calm:boolean}):boolean;
export function guestAnchor(world:{surface:(x:number,z:number,below?:number)=>number;clearance:(p:{x:number;y:number;z:number},height:number,radius:number)=>boolean},ground:(x:number,z:number)=>number):{x:number;y:number;z:number}|null;
