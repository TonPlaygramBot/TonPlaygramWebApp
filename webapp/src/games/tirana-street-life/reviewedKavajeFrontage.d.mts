import type {Storefront} from './registry.mjs';
export function reviewedKavajeFrontage(world:{buildings:readonly unknown[];roads:readonly unknown[]},
 stores:readonly {id:string;x:number;z:number;width:number}[]):Storefront[];
