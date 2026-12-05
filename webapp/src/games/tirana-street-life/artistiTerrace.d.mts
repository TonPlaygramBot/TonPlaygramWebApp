import type {StreetModel} from './streetModels.mjs';
type Point={x:number;z:number};
type Site=Point&{id?:string;buildingId?:string|number;street?:string;kind?:string;terrace?:boolean;yaw:number};
type Road={walk?:boolean;a:readonly number[];b:readonly number[];w?:number};
export const ARTISTI_TERRACE_REFERENCE:string;
export function isArtistiTerraceSite(site:Site):boolean;
export function artistiTerraceModel(world:{origin:readonly number[];buildings:readonly {id:string|number}[];roads:readonly Road[]},site:Site|undefined,rules:{clear:(point:Point,pad:number)=>boolean;blocked?:(x:number,z:number,pad:number)=>boolean;avoid?:(x:number,z:number,pad:number)=>boolean}):StreetModel|null;
