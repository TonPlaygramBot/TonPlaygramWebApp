type Patch=[offsets:number[],holes:number[],triangles:number[]];
export type Joint=[x:number,z:number,yaw:number,depth:number,slope:number,raised:0|1,patches:Patch[]];
export const SHOP_PAVING:readonly Joint[];
export const SHOP_LANDINGS:readonly Joint[];
export const SHOP_SHOULDERS:readonly Joint[];
export const SHOP_PLANTERS:readonly [x:number,z:number,yaw:number,landing:number][];
