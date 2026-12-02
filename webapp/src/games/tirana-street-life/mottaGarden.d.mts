import type {StreetModel} from './streetModels.mjs';
type Point={x:number;z:number};
export function mottaGardenModels(world:{origin:readonly number[];buildings:readonly {id:string|number}[];roads:readonly unknown[]},rules:{clear:(point:Point,pad:number)=>boolean;blocked?:(x:number,z:number,pad:number)=>boolean;avoid?:(x:number,z:number,pad:number)=>boolean}):StreetModel[];
