export const REVIEWED_BUILDING_HEIGHTS:Readonly<Record<string,{
 previous:number;anchor:[number,number];vertices:number;levels:number;
 label:string;evidence:string;
} & ({method:'levels'|'name';version:number} | {
 method:'occupancy';photo?:string;version:number;use:string;cm:number[];
 nodes:[id:number,version:number,level:number,x:number,z:number][];
} | {
 method:'named-exterior';photo:string;reference:string;reviewedOn:string;street:string;use:string;cm:number[];
} | {
 method:'street';wall?:number;elevation?:number|readonly number[];photo:string;version:number;use:string;cm:number[];
} | {
 method:'photo';photo:string;use:string;cm:number[];wall:number;
})>>;
export function reviewedBuildingHeight<T extends {id:string|number;h:number}>(building:T,buildings?:readonly unknown[]):T;
