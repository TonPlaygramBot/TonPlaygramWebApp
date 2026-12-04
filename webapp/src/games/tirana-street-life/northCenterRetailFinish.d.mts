export type NorthCenterRetailCase = Readonly<{id:string;host:string;name:string;label:string;street:string;shop:string;bg:string;fg:string;trim:number;secondary:number;source:string}>;
export const NORTH_CENTER_RETAIL_FINISH:readonly NorthCenterRetailCase[];
export function applyNorthCenterRetailFinish<M>(site:unknown,model:M):M;
