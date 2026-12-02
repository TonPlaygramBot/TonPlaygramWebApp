import type {MarketBay} from "./petroMarketRow.mjs";
export function todiSparFrontages(world:{buildings:ReadonlyArray<{id:string|number;p:ReadonlyArray<readonly [number,number]>;h:number}>;roads:ReadonlyArray<{way:string;walk:boolean;a:readonly [number,number];b:readonly [number,number];w:number}>}):(MarketBay&{style:string;furniture:boolean})[];
