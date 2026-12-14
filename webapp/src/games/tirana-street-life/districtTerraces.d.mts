import type {CafeTerraceSite} from './outdoorCafeCore.mjs';
type Point={x:number;z:number};
export function districtTerraces(
 blocked?:((x:number,z:number,pad:number)=>boolean)|null,
 terraces?:readonly CafeTerraceSite[],counters?:readonly Point[]
):CafeTerraceSite[];
export const courtyardTerraces:typeof districtTerraces;
