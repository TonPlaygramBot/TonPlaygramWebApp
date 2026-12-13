export const ZOGU_I_ZI:Readonly<{x:number;z:number;radius:number;poolRadius:number;roadWays:readonly string[];source:string;photo:string}>;
export const GARDEN_BUILDING:Readonly<{x:number;z:number;levels:Readonly<Partial<Record<string,number>>>;source:string;photo:string}>;
export function karlTopiaIsland(world: {roads: readonly {
  way?:string; tags?:{junction?:string}; nodeA?:number|string; nodeB?:number|string;
  a: readonly number[]; b: readonly number[]; w:number; tunnel?:boolean; bridge?:boolean;
}[]}): {x:number;z:number;radius:number}|null;
