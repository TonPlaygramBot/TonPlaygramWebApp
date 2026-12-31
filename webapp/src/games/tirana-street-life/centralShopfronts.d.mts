import type {StreetPart} from './streetModels.mjs';
import type {Storefront} from './registry.mjs';
type StreetStyle='bush'|'promenade'|'castle'|'market'|'villas';
export const centralStreets:ReadonlyMap<string,StreetStyle>;
export const centralFinishes:Readonly<Record<StreetStyle,{
  frame:number;base:number;metal:number;transom:number;plinth:number;panels:number;accent:number;bead:number;
}>>;
export function centralTrim(site:Storefront,parts:StreetPart[],career?:boolean):StreetPart[];
export function lagunaCounter(width:number,box:(color:number,x:number,y:number,z:number,w:number,h:number,d:number)=>void):void;
export function drawBusMark(ctx:CanvasRenderingContext2D,x:number,y:number,bg:string,fg:string):void;
