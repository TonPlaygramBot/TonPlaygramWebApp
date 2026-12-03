export type OldTownFixture={id:string;x:number;z:number;yaw:number;count:number;capacity:number;source:string};
export const MARKET_SETT_ID:string;
export const MARKET_ACTIVE_APPROACH_LIMIT:number;
export const OLD_TOWN_FURNITURE_BOUNDS:readonly number[];
export const OLD_TOWN_FURNITURE_SOURCE:string;
export function oldTownRacks(world:unknown,places:readonly unknown[],blocked?:(x:number,z:number,pad:number)=>boolean):OldTownFixture[];
export function marketSettPolygons(world:unknown,features:readonly unknown[],track?:unknown):number[][][][];
