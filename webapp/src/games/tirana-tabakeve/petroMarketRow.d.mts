export type MarketBay = {
 name:string;x:number;z:number;y:number;yaw:number;width:number;base:number;
 height:number;fascia:number;lettering:number;elevation:string;buildingId:string;approximate:boolean;
};
export function petroMarketRow(world:{buildings:ReadonlyArray<{id:string|number;p:ReadonlyArray<readonly [number,number]>;h:number}>;roads:ReadonlyArray<{way:string;walk:boolean;a:readonly [number,number];b:readonly [number,number];w:number}>}):MarketBay[];
export function petroMarketSteps(bay:MarketBay):{x:number;z:number;w:number;depth:number;top:number;direction:'down'|'up'}[];
