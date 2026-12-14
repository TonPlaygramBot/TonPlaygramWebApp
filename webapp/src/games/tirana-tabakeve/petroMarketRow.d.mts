export type MarketBay = {
 name:string;x:number;z:number;y:number;yaw:number;width:number;base:number;
 height:number;fascia:number;lettering:number;elevation:string;buildingId:string;approximate:boolean;sourceId?:string;
};
type MarketWorld = {buildings:ReadonlyArray<{id:string|number;p:ReadonlyArray<readonly [number,number]>;h:number}>;roads:ReadonlyArray<{way?:string;walk:boolean;a:readonly [number,number];b:readonly [number,number];w:number}>};
export const PETRO_VJOSA_ID: 'node/12412793811';
export function petroMarketRow(world:MarketWorld):MarketBay[];
export function petroVjosaBay(world:MarketWorld&{storefronts?:ReadonlyArray<{id:string;kind:string;buildingId?:string|null;point:readonly [number,number]}>}):MarketBay|null;
export function petroMarketSteps(bay:MarketBay):{x:number;z:number;w:number;depth:number;top:number;direction:'down'|'up'}[];
