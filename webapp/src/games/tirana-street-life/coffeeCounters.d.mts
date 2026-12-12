import type {Storefront} from './registry.mjs';
import type {WindowPlan} from './shopWindows.mjs';
import type {StreetPart} from './streetModels.mjs';

export type Counter = {x:number;z:number;center:number;bakery:boolean};
export function coffeeCounters(stores:readonly Storefront[],guards:{
  clear:(p:{x:number;z:number},pad:number)=>boolean;
  blocked?:((x:number,z:number,pad:number)=>boolean)|null;
  avoid:(x:number,z:number,pad:number)=>boolean;
  walks:readonly unknown[];
}):Map<string,Counter>;
export function counterTrim(store:Storefront,plan:WindowPlan,counter?:Counter):StreetPart[];
