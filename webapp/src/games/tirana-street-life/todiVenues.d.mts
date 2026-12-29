import type {StreetModel,StreetSign} from './streetModels.mjs';
import type {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
type Point={x:number;z:number};
type VenueSign=StreetSign & {plain:boolean;todiMark:string};
export type Venue=StreetModel & {key:string;name:string;buildingId?:string;depth:number;width:number;signs:VenueSign[]};
export const TODI_KINGS_ID:string;
export function kingsTrim(s:unknown):Pick<Venue,'parts'|'signs'>|null;
export function todiVenues(world:typeof NEIGHBOURHOOD,occupied:readonly (Point&{id:string;width?:number})[],guards:{
 clear:(p:Point,pad:number)=>boolean;
 avoid:(x:number,z:number,pad:number)=>boolean;
 blocked?:((x:number,z:number,pad:number)=>boolean)|null;
}):Venue[];

export function todiGrandConnectors(world:typeof NEIGHBOURHOOD,occupied:readonly (Point&{id:string;width?:number})[],shard?:Venue,kings?:unknown,blocked?:((x:number,z:number,pad:number)=>boolean)|null):Venue[];
